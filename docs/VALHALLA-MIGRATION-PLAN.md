# Préparation de Valhalla pour UPK

## Objectif et règle de sécurité

Préparer le remplacement futur de HeiGIT / openrouteservice par un moteur Valhalla exploité par UPK sur Cloudflare Containers, sans interrompre le routage actuellement en production.

**État de l'intégration :** le code Worker/Durable Object, l'adaptateur et la déclaration du Container sont préparés dans le dépôt. HeiGIT reste le fournisseur actif par défaut. Aucun Container n'a été démarré et aucune ressource payante n'a été provisionnée depuis le compte Cloudflare. La migration Durable Object est déclarée dans Wrangler ; elle ne sera appliquée qu'au déploiement autorisé du Worker.

La bascule et le retrait de HeiGIT sont deux opérations distinctes. Elles ne seront effectuées qu'après validation technique et autorisation explicite.

## État actuel vérifié

- Le point d'entrée serveur est `apps/web/src/lib/routing.server.ts`.
- La fonction `calculateRoadRoute` vérifie que l'origine et la destination se trouvent dans les limites du Niger enregistrées dans D1 (`admin_boundaries`, pays `NE`, niveau `ADM0`).
- Le fournisseur actuel est appelé côté serveur à `https://api.heigit.org/openrouteservice/v2/directions/{profile}/geojson`.
- Le secret actuel est `ORS_API_KEY`.
- Le résultat attendu par l'application contient : distance en mètres, durée en secondes, géométrie GeoJSON LineString, étapes d'instruction et attribution OpenStreetMap.
- Les profils exposés sont conduite, marche et vélo. Les coordonnées précises ne sont envoyées au fournisseur qu'après une demande explicite d'itinéraire.

## Architecture cible

1. Conserver `calculateRoadRoute(input)` comme interface unique utilisée par l'API UPK.
2. Isoler les fournisseurs dans des adaptateurs serveur distincts : HeiGIT et Valhalla.
3. Ajouter une sélection de fournisseur côté serveur, contrôlée par configuration. La valeur par défaut restera HeiGIT tant que Valhalla n'aura pas passé les tests.
4. Héberger Valhalla dans un ou plusieurs Cloudflare Containers privés. Le navigateur ne doit jamais appeler directement le conteneur.
5. Faire passer les requêtes par un répartiteur serveur qui choisit une instance saine et disponible, applique des délais d'expiration et des limites de concurrence, et observe les erreurs et la latence.
6. Garder les données routières du Niger dans un volume préparé et versionné. Le processus de construction du graphe OSM doit être reproductible ; le démarrage d'une instance ne doit pas reconstruire le graphe.
7. Conserver la validation géographique Niger côté UPK avant tout appel au moteur.

## Correspondance des profils et données

| Contrat UPK | Valhalla |
|---|---|
| conduite | costing `auto` |
| marche | costing `pedestrian` |
| vélo | costing `bicycle` |
| origine / destination | `locations` avec longitude et latitude |
| distance / durée | `trip.summary.length` et `trip.summary.time` (conversion des unités vérifiée dans l'adaptateur) |
| géométrie | `trip.legs[].shape` décodée en GeoJSON LineString |
| étapes | `trip.legs[].maneuvers` normalisées vers le format d'instruction UPK |

L'adaptateur devra décoder la géométrie Valhalla, valider chaque coordonnée, convertir explicitement les unités, borner le nombre d'étapes et produire les instructions françaises, anglaises et arabes via les fonctions de domaine UPK. Il ne doit jamais retourner une distance à vol d'oiseau comme solution de repli.

## Continuité de service et montée en charge

- Garder plusieurs instances prêtes avant les périodes de forte activité, plutôt que compter uniquement sur un démarrage à froid.
- Mesurer la latence, la mémoire, le CPU, les requêtes simultanées, les redémarrages et les erreurs par instance.
- Distribuer les demandes entre instances saines et retirer du pool une instance défaillante.
- Prévoir une capacité de réserve et déclencher l'ajout de capacité avant saturation.
- Réduire le pool seulement lorsque la demande est durablement basse et qu'une réserve suffisante reste disponible.
- Ne pas présenter de file d'attente volontaire à l'utilisateur. Si la capacité maximale est atteinte, le système doit signaler une indisponibilité temporaire plutôt que bloquer indéfiniment ou renvoyer un trajet fictif.
- L'autoscaling des Cloudflare Containers ne doit pas être supposé natif : le contrôleur, le répartiteur et les limites de compte doivent être vérifiés et testés. Une montée en charge ne peut pas être garantie sans limites de capacité approuvées par Cloudflare.

## Cloudflare Containers — current platform constraints

This section records the platform behavior checked against Cloudflare's documentation on 12 December 2026. Recheck it before implementation because Containers is evolving.

- Containers are reached through a Worker and a Durable Object; the browser must never call the container directly.
- Cloudflare documents fixed-pool routing by addressing named instances. Random selection is a basic example, not a health-aware load balancer; UPK needs health checks, capacity-aware selection, and failure handling.
- Built-in stateless autoscaling is not currently available. A custom controller or a fixed, pre-warmed pool is therefore required; do not describe scale-out as automatic until the controller is implemented and load-tested.
- Cloudflare documents a Durable Object scheduling policy in public beta that lets application code choose image and instance size at start time. It gives lifecycle control but does not provide a built-in maximum-instance setting. Account limits still apply.
- The documented `durable_object` policy requires UPK to address a fixed pool of named Durable Objects. The current documented scaling guide uses random selection from that fixed pool; it does not provide health-aware routing, demand-based autoscaling, or a maintained warm-instance target.
- Container cold starts can take seconds and readiness must be checked before forwarding traffic. A running flag alone does not mean the Valhalla HTTP service is ready.
- Container disks are ephemeral by default. The Niger routing graph must be baked into a versioned image or restored through a tested snapshot/persistence workflow; it must not be assumed to survive container sleep.
- Containers may be stopped by platform events, including host maintenance. A warm reserve and instance recovery path are required; no single container can be treated as permanently available.
- Account-level concurrency limits are ceilings, not a promise of reserved capacity. Request higher limits and validate available capacity before promising high-volume service.

### Capacity policy for UPK

The initial production design should use a deliberately pre-warmed pool with a reserve, not start every new instance only after a surge arrives. A custom controller may increase/decrease the target pool based on measured concurrency, latency, CPU, memory and error rates. Scale-up thresholds must leave enough headroom for image placement and startup time.

UPK must not intentionally queue itinerary requests. If every healthy instance is at its safe concurrency limit, the system must not wait indefinitely or fabricate a route. The only safe response under a hard platform or account ceiling is a fast, explicit temporary failure; avoiding even that requires enough pre-provisioned headroom and verified account capacity. No finite configuration can guarantee success under unlimited or instantaneous demand.

### Choix d'intégration actuel

UPK déclare maintenant une classe Durable Object SQLite `ValhallaContainer` et une application Container séparée avec la politique `durable_object` (bêta publique). Cette étape intègre le moteur au code, mais ne vaut pas autorisation de production. Trois identifiants nommés forment le pool logique initial ; la sélection aléatoire n'est pas un répartiteur conscient de l'état de santé ni un autoscaler. Chaque instance limite les requêtes simultanées et renvoie rapidement une indisponibilité lorsqu'elle démarre ou est saturée.

Le premier choix de taille est désormais `standard-4` (4 vCPU, 12 Gio RAM, 20 Go disque) avec quatre threads Valhalla et une limite de trois itinéraires simultanés par instance. C'est la configuration de départ la plus robuste disponible dans les tailles standard Cloudflare, pas une capacité certifiée : le pic mémoire et disque du build Niger et la latence sous charge doivent être mesurés avant de confirmer ce choix.

L'extrait public Niger de Geofabrik est d'environ 77,5 Mo au dernier contrôle. La taille du PBF ne prédit pas à elle seule la taille du graphe Valhalla ni la mémoire de construction. Le graphe est encore téléchargé et construit au démarrage : ce mécanisme ne doit pas être conservé en production. Cloudflare propose des snapshots de système de fichiers en bêta publique, limités à 20 Go et avec une rétention de 30 jours renouvelée à la restauration ; ils sont liés à l'image qui les a créés. Nous devons tester ce mécanisme et sa procédure de renouvellement, ou produire un artefact de graphe versionné, avant la mise en production.

### Choix initial du conteneur et coût indicatif

- Taille retenue pour les essais : `standard-4` (4 vCPU, 12 Gio RAM, 20 Go disque), la plus grande taille standard actuellement documentée.
- Paramètres initiaux : quatre threads Valhalla, trois requêtes simultanées au maximum par instance afin de conserver une marge de ressources.
- Un pool de trois instances `standard-4` représente jusqu'à 36 Gio de RAM provisionnée et 12 vCPU. Cela ne garantit pas à lui seul le débit : le routage doit être conscient de la charge et chaque instance doit être testée.
- Aux tarifs Containers publiés le 7 décembre 2026, une instance `standard-4` active coûte environ 0,113 USD/heure même sans CPU consommé (mémoire et disque provisionnés), puis jusqu'à environ 0,401 USD/heure si les quatre vCPU sont utilisés en continu. Trois instances maintenues actives 24 h/24 représenteraient environ 244 USD/mois au repos, et jusqu'à environ 867 USD/mois à pleine utilisation CPU, hors Workers, Durable Objects, trafic sortant et autres frais. Le coût réel dépend du temps actif et de l'utilisation CPU.
- Aucun conteneur ne sera créé ou démarré avant validation du budget et autorisation de déploiement.

## Plan de validation avant bascule

1. Construire un graphe Valhalla à partir d'un extrait OSM Niger identifié et conserver la provenance, la date et la licence des données.
2. Vérifier la couverture routière dans les grandes villes et sur les axes interurbains, y compris les routes secondaires et pistes pertinentes.
3. Comparer sur un jeu de trajets de référence les profils voiture, marche et vélo : route trouvée, distance, durée, géométrie et instructions.
4. Tester les cas limites : coordonnées hors Niger, points non accessibles au réseau, absence de route, réponse malformée, expiration et panne d'instance.
5. Tester la charge progressive et les pics simultanés avec des mesures réelles ; vérifier la mémoire du graphe et la capacité de chaque configuration.
6. Tester la répartition multi-instances, la perte d'une instance, l'ajout/retrait de capacité et le comportement en cas de plafond Cloudflare atteint.
7. Vérifier le coût mesuré sur une période représentative, incluant mémoire, CPU, disque, stockage des graphes, trafic et éventuels objets de coordination.
8. Garder HeiGIT comme fournisseur actif tant que tous les critères ne sont pas satisfaits. Une comparaison parallèle ne doit pas envoyer deux fois les coordonnées GPS sans nécessité et autorisation appropriée.
9. Faire une bascule contrôlée via configuration, surveiller les résultats, et conserver une procédure de retour immédiat vers HeiGIT.
10. Ne retirer `ORS_API_KEY`, le code HeiGIT et la documentation correspondante qu'après une période de stabilité validée et une autorisation explicite.

## Critères obligatoires d'acceptation

- Aucun itinéraire fictif ni fallback à vol d'oiseau.
- Aucun appel direct au moteur depuis le navigateur.
- Les limites Niger, la confidentialité GPS, le rate limiting et `Cache-Control: no-store` restent appliqués.
- Les trois profils et les trois langues fonctionnent.
- Résultats comparables ou meilleurs que le fournisseur actuel sur le jeu de référence.
- Capacité et coûts mesurés avec une marge de réserve définie.
- Test de panne et retour arrière réussi.
- HeiGIT reste intact tant que la bascule n'est pas expressément autorisée.

## État des opérations

Le dépôt contient désormais la classe Durable Object, l'adaptateur Worker, le Dockerfile et la déclaration de migration SQLite. Aucune migration D1 n'est ajoutée. La migration Durable Object et l'application Container ne seront créées sur le compte qu'au déploiement Cloudflare. Le fournisseur par défaut reste HeiGIT ; aucun secret n'est modifié et HeiGIT n'est pas retiré.
