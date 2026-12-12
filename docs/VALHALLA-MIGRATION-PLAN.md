# Préparation de Valhalla pour UPK

## Objectif et règle de sécurité

Préparer le remplacement futur de HeiGIT / openrouteservice par un moteur Valhalla exploité par UPK sur Cloudflare Containers, sans interrompre le routage actuellement en production.

**État pendant cette préparation :** HeiGIT reste le fournisseur actif. Aucun conteneur, stockage, service Cloudflare ou ressource payante n'est créé. Aucune clé ni aucun secret n'est ajouté. Aucun changement de base de données n'est requis.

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

## Hors périmètre de cette préparation

Cette étape documentaire ne déploie pas Valhalla, ne modifie pas le routage de production, ne change pas les secrets, ne crée pas de ressources Cloudflare, ne lance aucune migration D1 et ne retire pas HeiGIT.
