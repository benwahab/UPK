# UPK — Consignes de reprise pour toute IA

> **À lire avant toute intervention.** Ce document complète `AGENTS.md`. En cas de contradiction, respecter les décisions explicites du propriétaire du projet et les règles de sécurité de `AGENTS.md`. Ne jamais interpréter une ancienne note historique comme une autorisation de réactiver une fonctionnalité retirée.

## 1. Règle absolue de reprise

Avant de modifier quoi que ce soit :
1. Lire `AGENTS.md`, ce document et la documentation liée au fichier concerné.
2. Examiner l'état actuel de `main`, les derniers commits et les changements déjà présents. Ne pas supposer que le code correspond à une ancienne description.
3. Identifier la règle métier concernée et les tests qui la protègent.
4. Faire uniquement une modification ciblée, justifiée par un défaut vérifié ou une demande explicite du propriétaire.
5. Mettre à jour la documentation et les tests dans le même travail.
6. Rapporter précisément les fichiers, commits, tests exécutés et éventuelles limites.

**Une IA qui reprend le projet n'a pas le droit de réinterpréter, simplifier, remplacer ou annuler une décision métier déjà validée.** En cas de doute, ne pas modifier : demander au propriétaire.

## 2. Gouvernance Git et déploiement

- Dépôt unique : `benwahab/UPK`.
- Branche de travail unique : `main`. Aucun branchement, tag, PR, rebase, amendement d'un commit publié ou push forcé.
- Ne jamais faire de reset destructif. Un retour arrière se fait par un commit `git revert` après diagnostic.
- Les commits sont atomiques et décrivent leur objectif.
- Le déploiement automatique en production après réussite de la CI sur le commit exact de `main` est **volontaire et autorisé par le propriétaire**. Ne pas le désactiver, le contourner ou ajouter une étape manuelle.
- Ne pas affirmer qu'un changement est déployé si une exécution de déploiement réussie et correspondant au SHA exact n'a pas été vérifiée.
- Un statut absent n'est pas un succès. Un ancien run vert ne valide pas un nouveau commit.

## 3. Environnements : production unique

- URL publique principale : `https://universpk.com`.
- Environnement distant unique : Worker Cloudflare `upk`, D1 `upk`, R2 `upk-photos`.
- Aucun staging : ne pas recréer `upk-staging`, `upk-photos-staging`, `[env.staging]`, `CLOUDFLARE_ENV=staging` ou `--env staging`.
- Tests automatisés en local. Vérifications distantes non destructives uniquement, sauf demande explicite.
- Ne jamais afficher, copier dans Git ou inscrire dans la documentation une valeur de secret, un mot de passe ou un jeton.

## 4. Règles métier non négociables

### GPS et recherche
- Le GPS est obligatoire pour **toute recherche publique**, y compris recherche par nom, catégorie, ville, quartier, suggestions et recherche lancée par Ben.
- Obtenir une position fraîche ; ne pas réutiliser une position ancienne pour contourner l'obligation.
- **Ne jamais faire confiance à `lat`/`lng` dans l'URL.** Le loader SSR ne renvoie aucun résultat. Le client n'active les recherches/suggestions qu'après avoir obtenu une position fraîche du navigateur et vérifié qu'elle correspond aux coordonnées de navigation.
- Une URL partagée ou forgée contenant des coordonnées ne doit pas afficher de résultats sans vérification GPS active dans la session.
- Sans coordonnées GPS autorisées et disponibles : aucun résultat de recherche ni suggestion ne doit être affiché. Expliquer le problème et permettre de réessayer.
- **Résultats limités au pays où se trouve la personne (décision du propriétaire, 2026-12-04).** Avec `lat`/`lng` et sans `countryCode` explicite, l'API déduit le pays de la position et ne renvoie que les lieux de ce pays, même si `allCountries` est `true` ou si le rayon est élargi. Ne pas réintroduire un mélange de pays dans une recherche faite depuis l'accueil, la voix ou Ben.
- Aucun mode de secours par ville saisie, adresse saisie, IP, position approximative ou recherche sans GPS.
- Fermer l'avis de refus GPS ne donne pas l'autorisation de chercher : cela masque uniquement l'avis. La recherche reste bloquée tant que le GPS n'est pas disponible.
- Ne jamais affaiblir les tests GPS pour rendre les parcours plus faciles. Les tests doivent refléter cette règle.

### Catalogue de produits
- La publication par un professionnel autorisé rend le produit directement actif/disponible : pas de validation manuelle supplémentaire du produit.
- La visibilité publique reste conditionnée par les contrôles d'approbation du professionnel, de l'établissement et du lieu ainsi que par l'état actif et la disponibilité.
- Ne pas transformer cette règle en publication publique sans contrôle du professionnel ou de l'établissement.
- Ne pas ajouter un workflow de modération des produits sans demande explicite.

### Assistant Ben
- Le champ de saisie écrite reste utilisable même si la voix est indisponible.
- Les suggestions écrites doivent pouvoir rester visibles pendant que Ben prononce son message d'accueil.
- Elles sont suspendues pendant les phases d'écoute active et de réflexion/recherche afin d'éviter les conflits d'état.
- Les API vocales sont celles du navigateur ; ne pas ajouter un service vocal externe, un envoi audio ou une dépendance payante sans autorisation.
- Aucun transcript ni audio ne doit être persisté ; seuls les réglages de préférence documentés sont stockés.

### Produit et architecture
- UPK reste une PWA web installable desktop et mobile en v1.0. TWA/Expo restent différés jusqu'à décision explicite.
- Stack de référence : TanStack Start/React/TypeScript, tRPC, D1/Drizzle, R2, Better Auth, Cloudflare Workers.
- Pas de dépendance Lovable ni Supabase.
- Pas de modification d'une migration D1 déjà appliquée : migration additive uniquement.
- Ne pas inventer de données de lieux, coordonnées, horaires, numéros, validations ou provenance.

## 5. État des deux dernières corrections

Les deux commits suivants sont déjà sur `main`. Ne pas les annuler ni réintroduire le comportement précédent :

| Commit | Fichier | Correction |
| --- | --- | --- |
| `74da0a6195317c30e8c6161ed167d79d1caf7df1` | `apps/web/src/components/voice-assistant.tsx` | Les suggestions écrites ne sont plus masquées simplement parce que Ben parle. Elles restent bloquées pendant `listening` et `thinking`. |
| `7110212adb9e117091461d9afe2d97a3fdd1e5aa` | `apps/web/src/routes/$locale/index.tsx` | Ajout du bouton « Fermer » (et traductions EN/AR) dans l'avis GPS. Il ferme l'avis seulement ; il ne permet pas la recherche sans GPS. |

Tests E2E récemment ajustés sur `main` pour correspondre au GPS obligatoire et aux suggestions de Ben :
- `bdfb49da2842979e475cf06f74e426194d322221`
- `77102cda23af0012e9c0d18838cd480ffbcd32fa`
- `8c59b4b0e17e9cd7d20d9bfd91e12df53c1349c7`

Ces références attestent des changements de code/tests, **pas** de leur validation CI ni de leur déploiement.

## 6. Qualité : comment valider

Avant de conclure une intervention :
- `pnpm lint`
- `pnpm typecheck`
- `pnpm test`
- `pnpm build`
- `pnpm e2e` (avec préparation locale requise par le dépôt)

Pour les modifications GPS, vérifier au minimum :
1. GPS autorisé : position fraîche obtenue et résultats/suggestions autorisés.
2. GPS refusé : aucun résultat ni suggestion ; message explicatif visible.
3. Fermeture de l'avis : l'avis disparaît, mais la recherche reste impossible sans GPS.
4. Réessai après autorisation : la position est récupérée et la recherche reprend.

Pour Ben, vérifier que les suggestions textuelles apparaissent pendant la synthèse vocale et ne perturbent pas l'écoute ni la recherche.

Ne jamais modifier un test uniquement pour faire passer la CI si cela réduit une exigence produit. Corriger le code ou expliquer pourquoi le test est erroné.

## 7. Correction anti-contournement GPS (2026-12-02)

- Le loader de l’accueil ne lance plus de recherche à partir des coordonnées de l’URL ; il renvoie `EMPTY_RESULTS` et charge uniquement les catégories.
- Le client garde les recherches, suggestions et résultats produits désactivés jusqu’à obtention d’une position fraîche via `getCurrentPosition` dans la session et concordance exacte avec `lat`/`lng` de navigation.
- En cas d’échec GPS lors d’une nouvelle recherche, l’autorisation locale précédente est invalidée ; une navigation interne avec des coordonnées différentes déclenche une nouvelle vérification.
- Si le navigateur signale un changement de permission GPS vers `prompt` ou `denied` pendant la session, l’autorisation gardée en mémoire est immédiatement invalidée ; `denied` affiche en plus le message de refus. Test E2E : retrait de permission en cours de session.
- `e2e/home.spec.ts` couvre l’URL avec coordonnées falsifiées lorsque le GPS est refusé, ainsi que le rendu sans JavaScript avec des coordonnées dans l’URL : aucun résultat ne doit apparaître.
- Limite à connaître : les API de recherche restent des endpoints serveur accessibles directement. Le garde-fou protège le parcours de l’application web ; il ne constitue pas une preuve anti-fraude côté serveur pour un client externe qui appelle directement les API. Ne pas prétendre que les coordonnées GPS sont cryptographiquement attestées.

## 8. Cache PWA et GPS (2026-12-02)

- Le service worker passe à `upk-v11` afin de supprimer les anciens caches à l’activation.
- Les navigations contenant `q`, `category`, `lat`, `lng` ou `radius` sont réseau uniquement : elles ne sont ni stockées dans le cache des pages ni servies depuis ce cache hors connexion. En cas d’échec réseau, afficher la page hors ligne.
- `e2e/pwa.spec.ts` vérifie qu’aucune URL de recherche ou de coordonnées n’entre dans le cache PWA. Attention : ce fichier est volontairement ignoré si `E2E_BASE_URL` n’est pas défini ; il doit donc être exécuté contre un déploiement où le service worker est actif.

## 9. État CI à la reprise

Au moment de la rédaction, les deux derniers commits de correction n'avaient pas de run `push` visible via les contrôles GitHub consultés et aucun statut de commit n'était remonté. **CI non confirmée ; déploiement non confirmé.** Rechercher à nouveau les runs associés au SHA courant avant toute conclusion. Ne pas reprendre l'ancien échec E2E comme s'il s'agissait du résultat des nouveaux commits.

## 10. Documentation à maintenir

- `AGENTS.md` : règles permanentes du dépôt et consignes aux agents.
- `docs/AI_HANDOFF.md` : décisions métier, garde-fous et état de reprise IA.
- `docs/ASSISTANT.md` : comportement de Ben, voix, suggestions et GPS.
- `docs/RUNBOOK.md` : procédures d'exploitation et de déploiement.
- `docs/ARCHITECTURE.md` : architecture et décisions techniques.
- `docs/CAHIER_DES_CHARGES.md` : exigences fonctionnelles.
- `docs/PLAN_DE_TRAVAIL.md` : jalons et travaux.

Quand une règle change sur demande du propriétaire, mettre à jour ce document et les documents spécialisés concernés dans le même ensemble de commits. Ajouter une date et un résumé de la décision. Ne jamais effacer les anciennes notes historiques sans les marquer clairement comme obsolètes.


## 9. Limitation de débit de la recherche de produits (2026-12-02)

- La route publique `/api/public-product-search` applique désormais son propre quota par IP hachée : 120 requêtes par fenêtre de 60 secondes, avec le dépôt D1 de limitation de débit déjà utilisé par la recherche publique tRPC.
- Cette protection est distincte du quota de `search.places` : un client ne doit pas pouvoir contourner le quota de recherche général en appelant directement la route produits.
- L'adresse IP n'est pas enregistrée en clair par cette route ; seul son hash avec le secret dédié `RATE_LIMIT_SALT` (ou, s'il est absent, le secret obligatoire `BETTER_AUTH_SECRET`) sert d'identifiant de quota. Aucun sel public codé en dur ne doit être utilisé.
- En cas de dépassement, la route renvoie HTTP 429 et une liste vide.

## 10. Hiérarchie des catégories de contribution (2026-12-02)

- Le formulaire « Proposer un lieu » doit afficher les rubriques principales puis leurs sous-catégories, y compris celles qui ne possèdent encore aucun lieu publié. L'absence de lieu publié ne doit pas faire disparaître un type de lieu que le contributeur peut proposer.
- La catégorie historique de slug `sante` est conservée pour les fiches existantes et la recherche, mais elle ne doit pas apparaître comme un choix enfant sous la rubrique « Santé » : elle ferait doublon avec le nom de la rubrique.
- Sous « Santé », les choix du formulaire sont : Pharmacie, Clinique, Cabinet médical, Laboratoire, Centre de santé intégré (CSI), Hôpital, Maternité, Opticien. Ne pas ajouter « Autre » sans validation explicite.
- « Guichet » est une sous-catégorie de « Services financiers » ; ne pas réintroduire « Point de paiement ».
- Les catégories historiques et leurs références sont conservées. Les libellés « Services financiers » et « Laboratoire » sont adaptés dans le formulaire de contribution uniquement ; aucune migration D1 supplémentaire n'est nécessaire pour ces libellés.
- Les sous-catégories des autres rubriques ne doivent pas être inventées ou étendues sans décision explicite du propriétaire.




## 12. Cloudflare Stream pour les publicités (2026-12-04)

- Le secret Worker existant est nommé `CLOUDFARE_STREAM_API_TOKEN` (orthographe historique sans le deuxième `L`). Les routes d'ajout, de vérification et de suppression des vidéos publicitaires doivent lire exactement ce binding, comme la suppression planifiée dans `server.ts`.
- Ne pas créer un second secret avec une orthographe différente et ne jamais inscrire sa valeur dans le dépôt. `CLOUDFLARE_ACCOUNT_ID` reste le binding du compte.
- Le flux d'envoi TUS et la validation des vidéos restent inchangés ; ce correctif aligne uniquement le nom du binding.


### Diagnostic sécurisé Stream (2026-12-04)

- La route `POST /api/partners?stream-upload=1` journalise désormais un identifiant de diagnostic, l'étape, le statut HTTP Cloudflare, le Ray ID et au plus trois codes/messages d'erreur Cloudflare (messages tronqués à 240 caractères et nettoyés des retours de ligne).
- En cas de refus, la réponse réservée à l'administrateur inclut le statut HTTP, les codes/messages fournisseur et l'identifiant de référence. En cas d'échec réseau, elle inclut uniquement la référence.
- Ne jamais journaliser le corps complet de la réponse fournisseur, les en-têtes d'autorisation, le jeton Stream ou les métadonnées d'authentification.
- Cette instrumentation n'altère pas le protocole TUS ni les règles d'upload. Après déploiement, refaire un essai depuis le dashboard et utiliser le message affiché ainsi que l'entrée Workers Logs correspondante pour corriger la cause.

## 11. Mode maintenance global (2026-12-03)

- Le contrôle est implémenté dans `apps/web/src/server.ts` ; le panneau
  Super Admin est intégré dans `apps/web/src/routes/$locale/admin/moderation.tsx`
  via `MaintenanceAdmin`. L'endpoint de contrôle est
  `/api/admin/overview?maintenance=1`.
- L'accès au réglage exige une session Better Auth vérifiée et un e-mail
  présent dans le secret `ADMIN_EMAILS`. Les changements sont inscrits dans
  `journal_admin`.
- En mode actif, les pages publiques reçoivent une page HTML localisée avec
  HTTP 503 ; les API `/api/*` hors authentification renvoient JSON 503.
  Les ressources statiques et les routes de connexion/authentification sont
  exemptées. Le Super Administrateur autorisé garde l'accès.
- La migration source est désormais `0025_maintenance_mode.sql`, pas 0024.
  La production avait déjà appliqué `0024_product_stock_search.sql` le
  2026-12-02 ; réutiliser 0024 aurait créé une collision. L'ancien fichier
  non appliqué `0024_maintenance_mode.sql` a été retiré et remplacé par
  `0025_maintenance_mode.sql`.
- Contrôle D1 production du 2026-12-03 : `d1_migrations` contient
  `0024_product_stock_search.sql` comme dernière migration appliquée ;
  aucune ligne `site_maintenance` n'existe. La migration 0025 reste à appliquer.
- Le workflow `.github/workflows/deploy-production.yml` bloque le déploiement
  tant que D1 signale une migration en attente. Ne pas déployer le wrapper
  Worker avant l'application de 0025.
- État : code source et documentation alignés ; migration et déploiement
  production non confirmés ; aucun test de bout en bout du mode maintenance
  en production n'a été déclaré.


## 11. Recherche limitée au pays de la position (2026-12-04)

- Symptôme rapporté : depuis le Niger, la recherche ne montrait que des lieux du Bénin (13 244 lieux BJ au catalogue).
- Décision du propriétaire : UPK est un guide local ; une personne ne voit que les lieux du pays où elle se trouve. GPS obligatoire (règle inchangée), position prise au lancement, recherche bloquée sans position.
- Implémentation : `createD1PlaceRepository` (`packages/api/src/repositories.ts`) déduit le pays avec `resolveCountryAt` (limites ADM0, `admin_boundaries`), puis, hors polygone ou sans table, par vote majoritaire des 5 lieux publiés les plus proches. Résultat mis en cache par cellule d'environ 1 km. Un `countryCode` explicite passé à l'API reste prioritaire.
- Sans `lat`/`lng`, l'API reste globale : seules les routes serveur directes (robots, appels API) sont concernées ; le parcours web, lui, n'envoie jamais de recherche sans position vérifiée.
- Tests ajustés sur demande explicite du propriétaire (contrainte de pays plus forte, pas un affaiblissement du GPS) : « respecte un rayon explicite plus large » (le rayon ne franchit plus la frontière) et « ne montre pas une ville d'un autre pays que celui de la position ». Nouveau test : « ne propose que les lieux du pays où se trouve la personne ».
- Limite : si la position tombe hors de tous les polygones et loin de tout lieu publié, aucun filtre de pays n'est appliqué (le rayon par défaut de 25 km continue de borner la recherche).

## 12. Audit « rien de factice » (2026-12-04)

- Corrigé : `hashIp` (`apps/web/src/lib/trpc.server.ts`) utilisait le sel public `"upk-rate-limit"` quand `RATE_LIMIT_SALT` était absent ; il utilise maintenant `BETTER_AUTH_SECRET`, comme `public-product-search`.
- Vérifié, déjà conforme : aucune clé Turnstile de test dans le code (clé de site via `VITE_TURNSTILE_SITE_KEY`, secret via `TURNSTILE_SECRET_KEY` ; sans secret, la vérification échoue en production) ; l'inscription reste fermée si l'envoi d'e-mails n'est pas configuré ; `/api/poc` répond 404 en production ; aucune donnée de démonstration dans les migrations ni dans les routes.
- À vérifier par le propriétaire (valeurs hors dépôt, non lisibles par une IA) : que le secret Worker `TURNSTILE_SECRET_KEY` et le secret GitHub `VITE_TURNSTILE_SITE_KEY` sont des clés **réelles** (pas les clés de test Cloudflare), que le binding `EMAIL` et `EMAIL_FROM` sont configurés, et que le mot de passe du compte admin créé pour les tests a été remplacé.

## 13. Hauteur du carrousel publicitaire (2026-12-04)

- Sur les petits écrans, le média du carrousel utilise un cadre 4:3 afin d'augmenter sa hauteur et de rendre les images et vidéos plus visibles. À partir du breakpoint `sm`, le format 16:9 est conservé.
- Les images restent en `object-contain` et le lecteur Cloudflare Stream remplit le cadre : ne pas recadrer les images ni modifier le comportement de lecture vidéo pour ajuster la hauteur.


## État au 2026-12-04 (effacement de la recherche sur l'accueil)

- Effacer le champ de recherche réinitialise immédiatement l'état de recherche :
  les résultats, le compteur, les filtres de catégorie et les suggestions de
  l'ancienne requête sont masqués. La navigation retire les paramètres `q`,
  `category` et `radius` tout en conservant les coordonnées GPS déjà
  autorisées ; aucune nouvelle recherche n'est déclenchée.
- Test E2E dans `e2e/home.spec.ts` : après une recherche réussie, vider le
  champ retire la requête de l'URL, masque les résultats et restaure l'accueil.


## UPK Analytique (2026-12-04)

- Nouvelle page autonome Super Admin : `/$locale/admin/analytique`, accessible depuis le menu latéral de `/$locale/admin/moderation`. Ne pas ajouter ses indicateurs dans la Vue d'ensemble.
- Collecte propriétaire via `AnalyticsTracker` dans le layout localisé : pages vues anonymisées, identifiant visiteur pseudonyme conservé en localStorage et identifiant de session en sessionStorage. Les pages d'administration, connexion, compte et espaces professionnels/modérateur sont exclues.
- Aucun IP, nom, e-mail, texte de recherche, paramètre d'URL ou contenu de formulaire n'est enregistré. Le chemin est limité à 180 caractères ; la source externe est réduite au nom d'hôte. Pays, région et ville proviennent des métadonnées Cloudflare de la requête.
- Migration additive `0026_analytics_events.sql`. API de collecte : `POST /api/analytics/event`. API privée Super Admin : `GET /api/admin/analytics?days=7|28|90|365`, protégée par session vérifiée et `ADMIN_EMAILS`.
- Première version : visiteurs uniques, pages vues, sessions, actifs sur 5 minutes, évolution journalière, pages, sources, appareils et pays.
- Extension de collecte en cours : migration additive `0027_analytics_interactions.sql` pour clics génériques, recherches sans contenu saisi, temps d'engagement, conversions personnalisées et attribution UTM. Le tracker n'enregistre pas les libellés des boutons, le texte recherché, les contenus de formulaires, les noms, e-mails ni les paramètres d'URL hors UTM.
- Le tableau de bord expose maintenant nouveaux/retour, sessions engagées, taux et durée moyenne d'engagement, clics, recherches, conversions personnalisées et campagnes UTM. Les conversions restent à instrumenter sur les actions métier réellement réussies ; un clic sur un bouton ne doit jamais être présenté comme une conversion accomplie. Les parcours, entonnoirs, cohortes/retention, comparaisons avancées et exports ne sont pas encore terminés.
- Les données commencent à être collectées après le déploiement du tracker ; aucune donnée historique n'est reconstituée.
- Important : le workflow de déploiement refuse toute migration D1 en attente. La migration 0026 doit être appliquée à la D1 de production avant qu'un déploiement puisse être déclaré opérationnel. Ne pas appliquer de migration distante ni modifier Cloudflare sans autorisation explicite du propriétaire.
- Vérifier CI, génération automatique de `routeTree.gen.ts`, migration D1 et déploiement sur le SHA courant avant de déclarer la page opérationnelle.


## État au 2026-12-04 (extension de UPK Analytique)

- Collecte enrichie préparée dans le code : événements de clic (type uniquement), soumission de recherche (sans terme recherché), durée d'engagement par page et campagnes UTM.
- Les conversions personnalisées utilisent l'attribut HTML `data-analytics-event` sur une action métier. Ne l'ajouter qu'après confirmation du succès réel de l'action, jamais sur un simple clic qui pourrait échouer.
- Nouvelle table additive `analytics_interactions` prévue par `0027_analytics_interactions.sql`; les événements historiques `analytics_events` et leurs données ne sont pas reconstruits ni modifiés.
- L'API privée agrège nouveaux/retour, sessions engagées, engagement, clics, recherches, conversions personnalisées et campagnes. La page affiche ces métriques en plus des rapports existants.
- Avant déploiement, appliquer la migration 0027 à la D1 de production avec sauvegarde et vérifier la liste des migrations. Le workflow de déploiement bloque volontairement tant qu'une migration manque. Ne pas contourner ce garde-fou.
- Limites restantes : instrumentation des conversions métier, parcours et entonnoirs, cohortes et fidélisation, comparaisons de périodes, exports CSV et tests E2E dédiés. Ne pas annoncer une parité complète GA4.


- Instrumentation de conversions métier : événement `login_success` après authentification réussie, `account_application_submitted` après enregistrement réussi de la demande, `contribution_submitted` après création réussie d'une contribution et téléversements traités. Les clics personnalisés restent des clics ; ils ne sont pas comptés comme conversions.
- Comparaison : fenêtre précédente de même durée ; la variation n'est pas calculée si la période précédente n'a aucun visiteur.
- Export CSV généré côté navigateur à partir des agrégats déjà autorisés par l'API Super Admin ; aucune donnée personnelle brute n'est exportée.
- Vérification CI du commit `43b46c3` : lint, typecheck, tests et build réussis ; E2E en cours à cette date. Commit courant d'extension : `bdb5297`, à valider par sa propre CI avant déploiement.
- Production D1 `upk`: migration `0027_analytics_interactions.sql` was applied and verified on 2026-12-04. Confirmed `analytics_interactions` exists, all four indexes exist, and the migration is recorded in `d1_migrations`. The existing `analytics_events` table and its data were left intact.

## 13. Classement par distance (2026-12-04)

- Décision du propriétaire : avec une position, les lieux qui correspondent au texte tapé sont classés **du plus proche au plus lointain**, y compris quand un nom exact est plus loin (exemple signalé : « Garage » à 574 km passait avant « Garage Alfa » à 2,3 km, et les suggestions ne suivaient pas la distance).
- `search.places` : avec `lat`/`lng`, la clé « nom exact » est neutre ; l'ordre FTS devient distance, rang texte, vérifié, téléphone, nom, identifiant (curseur keyset adapté). Sans position, l'ordre précédent est conservé (nom exact d'abord).
- `search.suggest` : avec position, les vraies correspondances (score ≥ 700 : nom exact, début de mot, contient) sont triées par distance ; les fautes de frappe passent après.
- Test : « classe du plus proche au plus lointain, même si un nom exact est plus loin » (échoue sans le correctif).
- Limite connue : la sélection SQL des candidats de suggestion reste ordonnée par nom exact puis longueur (pas par distance) pour ne pas augmenter les lectures D1 à chaque frappe ; un lieu proche au nom long peut donc manquer parmi les 24 candidats d'une saisie très courte.

## 14. Noms partagés et zone de recherche (2026-12-04)

- Décision du propriétaire : une recherche sans lieu précis ne dépasse pas la zone où se trouve la personne (le GPS la localise, inutile de saisir la ville). Un lieu **nommé** de façon unique (ex. « Garage Ben ») reste trouvable partout dans le pays.
- Règle : si le texte est le nom exact de **plusieurs** lieux (ex. « Garage Auto »), c'est un terme générique ; la recherche garde le rayon par défaut (`DEFAULT_NEARBY_RADIUS_KM`, 25 km) autour de la position, du plus proche au plus lointain. Si un seul lieu porte ce nom, aucun rayon n'est appliqué.
- Implémentation : `countExactPlaceNames` et `sharedPlaceName` dans `packages/api/src/repositories.ts` ; un `radiusKm` explicite (bouton « élargir ») reste prioritaire.
- Test : « garde un nom partagé dans la zone de la personne, mais retrouve un nom unique partout ».
- Limite : « ville » = rayon de 25 km, pas les limites administratives (certains lieux n'ont pas de ville renseignée). Les suggestions en cours de frappe ne sont pas encore bornées par ce rayon.


## 15. UPK limité au Niger uniquement (décision du propriétaire, 2026-12-05)

- Le périmètre de production est désormais **Niger uniquement** (`NE`), y compris les parcours de création de compte et de contribution.
- Aucun pays autre que NE ne doit apparaître dans les listes, sélecteurs, API de géographie, validations serveur, schémas de pays actifs ou formulaires.
- Les demandes de création de compte de modération doivent vérifier strictement `countryCode === "NE"` et rattacher la zone sélectionnée à des limites administratives NE.
- Les contributions publiques utilisent uniquement le pays NE ; les schémas doivent rejeter les autres codes.
- La base D1 active a été nettoyée des enregistrements géographiques étrangers vérifiés. Ne pas relire ni réexposer des lignes étrangères ; ne vérifier que des agrégats de contrôle.
- Les sauvegardes historiques et exports hors base active doivent être audités séparément ; ne jamais prétendre à une purge irréversible tant que leur rétention n'est pas vérifiée.
- Une réouverture à d'autres pays nécessitera une nouvelle autorisation explicite du propriétaire.

## 15. Carte tablette et statut d'ouverture (2026-12-05)

- Carte : affichée seulement si `(min-width: 768px) and (min-height: 600px)`
  (`MAP_MEDIA_QUERY`, `apps/web/src/routes/$locale/index.tsx`). Un téléphone,
  même en paysage, ne charge jamais le composant. Tests e2e : 1280, 820×1180,
  390×844, 915×412 (`e2e/home.spec.ts`).
- Statut Ouvert/Fermé : `packages/domain/src/opening-hours.ts`
  (`openStatusAt`). Sous-ensemble prudent d'OSM `opening_hours` ; toute syntaxe
  non comprise (PH, off, mois, texte libre) renvoie `null` et rien n'est
  affiché. Fuseau fixe Niger UTC+1. Calculé côté client après hydratation.
  Seuls ~4,4 % des lieux du seed OSM ont des horaires.
- Photos : table `place_photos` existante mais aucune photo dans le seed OSM ;
  les résultats n'en affichent donc pas (rien d'inventé).
- Audit seed OSM Niger (6 986 lieux) : tous `NE`, tous avec coordonnées dans
  le pays, 3 doublons probables (même nom à ~100 m : Amandine, ITT
  Informatique, Bangaza), 20 sans zone de ville, 1 804 sans quartier, 6 563
  sans adresse. Aucune donnée modifiée.

## 16. Menu du tableau de bord super admin (2026-12-06)

- `apps/web/src/routes/$locale/admin/moderation.tsx` : le menu latéral est
  regroupé en quatre familles (Pilotage, Lieux et contenu, Équipe et accès,
  Système et compte). Aucune entrée n'a été retirée et les conditions
  d'affichage (`canModerate`, `canReviewReports`, `canManageContent`,
  `isSuperAdmin`) sont inchangées.
- Entrées ajoutées vers des blocs existants : « Publicités » (`#publicites`) et
  « Mode maintenance » (`#maintenance`). « Mon compte » pointait vers une ancre
  `#mon-compte` inexistante ; c'est maintenant un lien vers `/$locale/mon-compte`.
- `/$locale/admin/professionnels` est une page héritée (message
  « les établissements ne sont plus validés séparément ») : ne pas la lier dans
  le menu. Les demandes de compte professionnel se traitent dans
  « Administrateurs délégués ».
- À trancher par le propriétaire : `canManageContent = isSuperAdmin` dans
  `moderation.tsx`, alors que `delegue.tsx` propose un module « Gestion du
  contenu » aux délégués et que le serveur connaît `content:write`.
- Menu commun : `apps/web/src/components/admin-sidebar.tsx` exporte
  `AdminSidebar` (les quatre familles, mêmes conditions d'affichage) et
  `AdminShell` (charge `moderation.me`, déconnexion, mise en page). La
  modération l'utilise avec `active="overview"` (ancres locales) ; Analytique,
  Administrateurs délégués et Supervision sont enveloppés dans `AdminShell`
  (entrées d'ancre = lien vers `/$locale/admin/moderation#ancre`). L'espace
  délégué (`delegue.tsx`) n'a pas ce menu. Les liens « Retour » restent.

> **Mise à jour du 23/12/2026 :** les règles d'accès et d'affectation décrites dans cette section historique sont précisées et remplacées par la section 18 ci-dessous. L'approbation seule ne donne aucun rôle, et l'espace superviseur est strictement réservé au rôle superviseur attribué explicitement.

## 17. Superviseur : double validation (2026-12-06)

Décisions du propriétaire : le superviseur est un modérateur avec une
responsabilité en plus ; chaque modérateur est rattaché à un superviseur ; le
superviseur confie les lieux de sa zone à ses modérateurs ; quand un modérateur
valide, le superviseur revoit : s'il valide, le lieu est affiché, s'il rejette,
le modérateur reprend le lieu ; la validation du superviseur suffit à
publier. Le super admin voit tout ce que fait un délégué.

- Migration `0028_place_supervisor_reviews.sql` (table `place_supervisor_reviews`).
  **À appliquer en production (après sauvegarde R2) avant tout déploiement** :
  sans elle la file de modération échoue (jointure sur la table).
- Rôles dans `trpc.server.ts` : superviseur actif → `["moderator","supervisor"]`,
  modérateur rattaché à un superviseur actif → `["moderator","team_moderator"]`,
  tous deux avec `moderation:write`. Un modérateur sans superviseur n'a aucun
  droit de modération.
- Portée de la file (`ModerationScope`) : modérateur d'équipe = lieux confiés par
  mission ouverte ; superviseur = lieux dont les codes ADM1/2/3
  (`places.metadata.admin`) correspondent à ses territoires ; super admin et
  délégués = tout (inchangé).
- `moderation.approve` par un modérateur d'équipe ne publie pas : il crée une
  revue et renvoie `status: "submitted"` ; les autres rôles publient directement.
- `moderation.reviews` et `moderation.reviewDecide` : `approve` publie ; `reject`
  exige une note et le lieu revient au modérateur (`supervisorNote`). Seul le
  superviseur concerné ou le super admin décide. Tout est dans le journal d'audit.
- `moderation.reject` reste direct et audité. **Non fait** : la correction des
  champs d'un lieu par le modérateur (aucun écran d'édition n'existe).
- `/api/moderator/supervision` : `create_mission` accepte `placeId` ; le GET
  renvoie `zonePlaces`. La validation des comptes modérateurs par zone existait
  déjà (`review_application`).
- Tests : `contribution-repositories.test.ts` (parcours complet), `router.test.ts`.

## 18. Espace de gestion des comptes professionnels (2026-12-07)

Décisions du propriétaire : un espace que le super admin gère et peut déléguer ;
liste de tous les comptes (catégorie, date de création, position…) ; accepter
les demandes ; suspendre temporairement avec un message clair visible dans le
compte suspendu ; supprimer définitivement (le compte disparaît complètement) ;
le super admin voit tout ce que fait le délégué.

- Page `/$locale/admin/professionnels` (remplace l'ancienne page héritée) :
  filtres statut/catégorie/recherche, actions accepter, refuser, suspendre (message
  obligatoire, 5 caractères minimum), réactiver, supprimer (saisie de `SUPPRIMER`).
  Entrée « Comptes professionnels » dans le menu commun (famille Lieux et contenu).
- Droit délégable `professionals:write` (`delegates.ts`, `trpc.server.ts`,
  `delegues.tsx`, `delegue.tsx`). Un délégué doit être un modérateur approuvé et
  actif. `lib/professional-manager.server.ts` autorise le super admin (adresse
  protégée) ou un délégué ayant ce droit.
- API `/api/admin/professionals` (GET liste, POST `approve|reject|suspend|reactivate|delete`)
  appuyée sur `packages/api/src/professional-accounts.ts`. Le compte d'un super
  admin n'est jamais modifiable ici. Chaque action écrit dans `journal_admin`
  (`section = 'professionnels'`, `acteur_role = super_admin | professional_manager`).
- Suppression : lieux du compte (`source = 'professional'`) puis utilisateur
  (cascade : compte, établissement, produits, photos d'établissement) ; les objets
  R2 correspondants sont supprimés après coup. Le journal garde e-mail, nom et statut.
- Migration `0029_account_suspension.sql` : reconstruit `account_applications`
  pour autoriser `status = 'suspended'` (la contrainte de 0006 le refusait, donc
  l'ancienne suspension de `delegates.ts` échouait) et ajoute `suspension_message`,
  `suspended_at`, `suspended_by`. Suspendre met `places.actif = 0` ; réactiver le
  remet à 1. À la connexion, `/api/account-applications` renvoie
  `suspensionMessage` et `connexion.tsx` l'affiche.
- Tests : `packages/api/src/professional-accounts.test.ts`.

## 19. Délégation des publicités, partenaires et contenu d'accueil (2026-12-07)

Décision du propriétaire : une personne à qui il confie la gestion des publicités
devient autonome (publicités, partenaires, contenu d'accueil) et ses publications
s'affichent directement ; le super admin voit tout ce qu'elle fait.

- Droit délégable `content:write` (cases à cocher dans « Administrateurs délégués »,
  module dans l'espace délégué). Règle tranchée : la gestion du contenu n'est plus
  réservée au super admin ; la section `#contenu` et le menu suivent
  `isSuperAdmin || content:write`.
- `lib/delegated-access.server.ts` : `authorizeDelegatedPermission(request, permission)`
  autorise le super admin (adresse protégée) ou un délégué actif (modérateur approuvé)
  portant la permission ; remplace `professional-manager.server.ts`.
- `/api/partners` (publicités, vidéos Stream, partenaires, contenu d'accueil) utilise
  ce contrôle ; chaque écriture (POST/DELETE) d'un gestionnaire est tracée dans
  `journal_admin` (`section = 'contenu'`, `action = content.post|content.delete`,
  `acteur_role = super_admin | content_manager`).
- Le mode maintenance reste réservé au super admin.
- Pas de migration. Pas de test automatisé du route handler (nécessite workerd).

## 20. Audit de la recherche de produits par proximité (2026-12-07)

Principe du propriétaire : même logique de proximité pour tout produit
(« amoxicilline 300mg » → les pharmacies proches qui en ont ; une seule pharmacie
qui en a → une seule apparaît ; idem alimentation, garages, cliniques).

Constat sur `/api/public-product-search` :
- Conforme : seuls les produits actifs et `available`, d'établissements approuvés,
  de comptes approuvés (donc non suspendus) et de lieux validés/actifs ; tri par
  distance ; 5 résultats au plus ; `matchedCatalog` distingue « produit inconnu »
  de « produit connu mais indisponible ».
- Corrigé (2026-12-07) : « 300 mg » et « 300mg » sont équivalents
  (`normalizeProductQuery`, comparaison aussi sans espaces côté base).
- Non traité, décisions du propriétaire requises : rayon maximal autour de la
  personne (aujourd'hui aucun : les 5 plus proches du pays, même lointaines) ;
  ancienneté maximale de la disponibilité déclarée ; recherche des services et
  spécialités (garage spécialisé, clinique par spécialité) qui sont dans
  `services_json`/`details_json` des établissements et ne sont pas indexés ;
  tolérance aux fautes de frappe sur les noms de produits ; plafond de lectures
  D1 (la requête charge toutes les correspondances avant le tri).

### 20 bis. Décisions du 2026-12-07 sur la recherche

- Plusieurs structures proposent le produit ou le service : afficher toujours les
  plus proches, **sans rayon maximal**. Une seule structure : elle apparaît, quelle
  que soit la distance. (Comportement déjà en place, à ne pas restreindre.)
- La fraîcheur du stock est la responsabilité du professionnel, pas d'UPK : ne pas
  masquer les produits selon l'ancienneté de leur disponibilité.
- Services et spécialités recherchables (ex. « cardiologue » → cliniques) :
  `/api/public-product-search` renvoie aussi `services: { matched, items }` à partir
  de `establishment_services` (migration `0030_service_name_normalized.sql`,
  colonne `name_normalized` écrite par `professional-catalog.ts`). `searchStem`
  rapproche « cardiologue » de « cardiologie ». L'accueil affiche ces
  établissements et ne remplace plus les résultats normaux quand ils existent.
- À faire (apprentissage évolutif des mots tapés, ex. « musé nationale » →
  « Musée National Boubou Hama », puis « musé » compris) : non implémenté, en
  attente de décision sur les garde-fous.

## 21. UPK Maps — phase 1 : réseau faible (2026-12-07)

- Audit lecture seule demandé par le propriétaire (mission UPK Maps). Constats vérifiés : cartes Leaflet à tuiles raster (`tile.openstreetmap.org` sur la fiche, CARTO sur la carte d'itinéraire), itinéraires HeiGIT/ORS appelés côté serveur sans conservation du résultat, service worker `upk-v11` (statique + 50 pages, hors recherche/privé), aucun usage de `navigator.connection` avant ce chantier.
- **À vérifier (non confirmé)** : la CSP de `start.ts` n'autorise en `img-src` que `tile.openstreetmap.org` alors que la carte d'itinéraire charge des tuiles `cartocdn.com`, et `frame-src` n'autorise que Turnstile alors que les vidéos publicitaires utilisent `iframe.videodelivery.net`. Tester en production avant toute modification.
- **Règle préservée** : le GPS reste frais (`maximumAge: 0`) et les pages de recherche ne sont jamais mises en cache. Ne pas « optimiser » ces deux points sans décision du propriétaire.
- `packages/domain/src/network.ts` : `classifyNetwork` (fast / medium / weak / offline) combine l'API Network Information, `saveData`, la latence et le temps de réponse réellement mesuré ; les mesures réelles l'emportent. `shouldHoldHeavyMedia` vrai en weak/offline. Tests : `network.test.ts`.
- `apps/web/src/lib/use-network-quality.ts` : hook client (rend « fast » au premier rendu pour éviter l'écart d'hydratation).
- `ad-carousel.tsx` : sur réseau faible ou coupé, une vidéo n'est ni chargée ni lue ; un bouton ▶ la lance à la demande, et la rotation continue. Aucun changement sur bon réseau.
- Reste de la phase 1 : conservation des itinéraires calculés, derniers résultats de recherche, tuiles en cache.
- **Itinéraires conservés (phase 1, suite)** : `packages/domain/src/route-cache.ts` (logique pure, tests `route-cache.test.ts`) et `apps/web/src/lib/route-cache-storage.ts` (localStorage, clé `upk-route-cache-v1`). Chaque itinéraire calculé est gardé sur l'appareil uniquement (10 maximum, 7 jours, même destination à 50 m, même profil et langue, départ à moins de 500 m). Le calcul en ligne reste toujours tenté en premier ; l'itinéraire conservé ne sert qu'en secours si le calcul échoue, avec un bandeau « Itinéraire enregistré précédemment ». Le GPS reste frais (`maximumAge: 0`) et la position n'est jamais envoyée au serveur par ce mécanisme.
- **Phase 1, points examinés et volontairement non modifiés (2026-12-08)** :
  - *Recherche, derniers résultats et reprise* : `$locale/index.tsx` utilise `useInfiniteQuery` avec `initialData` et la clé `["search", q, pays, catégorie, rayon, lat, lng]`. La recherche produits est une requête séparée : son échec ne bloque pas les résultats principaux, et React Query réessaie déjà (3 tentatives, délai croissant). Garder les résultats précédents pendant un rechargement exigerait de revoir `initialData` et la règle « aucun résultat sans GPS frais vérifié » ; à ne faire qu'avec un test E2E dédié et l'accord du propriétaire.
  - *Tuiles de carte hors connexion* : le service worker ne traite que les requêtes de même origine, et la CSP (`connect-src 'self'`, `img-src` limité) empêche un cache de tuiles cross-origin sans la modifier. Les réponses « opaques » coûtent environ 7 Mo de quota chacune. Un cache de tuiles demande donc un fournisseur de tuiles à nous (UPK Maps phase 2/4, tuiles dans R2 sur notre domaine), pas un contournement.
- **Carte d'itinéraire : repli OpenStreetMap (2026-12-08)** : une capture du propriétaire montrait l'itinéraire calculé (1,2 km) mais un fond de carte gris et le diagnostic « CARTO ne renvoie pas les images ». `place-route-map.client.tsx` bascule maintenant, après deux échecs de tuiles CARTO consécutifs (ou si la clé est absente), sur `tile.openstreetmap.org` (déjà autorisé par la CSP et utilisé sur la fiche lieu, attribution conservée). La cause exacte du refus CARTO (clé, quota, CSP) reste non confirmée.

## 22. UPK Maps — tuiles vectorielles UPK (2026-12-09)

- **Cause trouvée du fond gris de CARTO** : la CSP de `start.ts` n'autorisait en `img-src` que `tile.openstreetmap.org`, donc les images `cartocdn.com` étaient bloquées par le navigateur, quelle que soit la clé. CARTO n'est plus utilisé.
- **Chaîne UPK** : `build-niger-tiles.yml` (manuel) fabrique `niger.pmtiles` avec Planetiler (OpenMapTiles, données OSM Geofabrik), rend des aperçus dans `docs/maps/` et, avec `upload_r2=true`, envoie le fichier et les polices (Noto Sans Regular/Medium, dépôt protomaps/basemaps-assets) dans le bucket R2 `upk-tiles`. **Au 2026-12-09 l'envoi fonctionne** (permission « Workers R2 Storage : Edit » ajoutée au jeton ; `niger.pmtiles` et 16 fichiers de polices présents dans `upk-tiles`, affichage validé par le propriétaire sur téléphone).
- **Service** : `server.ts` `serveTiles` sert `/tuiles/niger.pmtiles` (plages d'octets, 206) et `/tuiles/polices/<police>/<plage>.pbf` depuis le binding `TILES` (`infra/wrangler.toml`). Clés autorisées : `isAllowedTileKey` ; plages : `parseByteRange` (`packages/domain/src/http-range.ts`, testés). Sans fichier dans R2, la route répond 404.
- **Affichage** : `apps/web/src/lib/upk-basemap.ts` (`addUpkBasemap`) ajoute un fond MapLibre dans les cartes Leaflet existantes (`@maplibre/maplibre-gl-leaflet`, `maplibre-gl`, `pmtiles`), avec le style `buildUpkMapStyle` (`packages/domain/src/map-style.ts`, clair/sombre selon `data-theme`). **Repli automatique sur OpenStreetMap** si `/tuiles/niger.pmtiles` n'est pas servi, si WebGL manque ou si le fond vectoriel échoue (3 erreurs). Aucune dépendance à CARTO. Les cartes des lieux et des itinéraires l'utilisent.
- **CSP** : ajout de `blob:` à `img-src`, `worker-src` et `child-src` (MapLibre). Le service worker ne traite pas `/tuiles/*`.
- Pictogrammes : emojis dessinés en canvas (provisoire). Les polices et le style ne couvrent pas l'arabe. Les tuiles ne sont pas encore mises en cache hors connexion.

- Accueil : après le lancement d'une recherche (touche Entrée/Rechercher, clic sur une suggestion), `closeKeyboard()` (`routes/$locale/index.tsx`) retire le focus du champ pour refermer le clavier du téléphone. Ne change ni la règle GPS ni la requête.

- i18n : la page Mon compte (`account-settings.tsx`) et le carrousel de publicités (`ad-carousel.tsx`, prop `locale`) sont traduits fr/en/ar. Les écrans admin/modération restent en français (décision à confirmer par le propriétaire).

- Thème (décision propriétaire 2026-12-09) : clair par défaut ; sombre seulement si la personne le choisit avec le bouton (`upk-theme` dans localStorage). Le site ne suit plus le réglage du téléphone (script du `<head>` dans `__root.tsx`, repli `prefers-color-scheme` retiré de `tokens.css`). Le fond de carte ne change pas en direct au basculement (rechargement nécessaire).

- i18n admin : audit des écrans admin (modération, supervision, délégués, analytique, professionnels, espace modérateur, publicités) : déjà fr/en/ar ; seuls les titres de page de supervision et délégués étaient en français, corrigés. En-têtes du CSV du journal d'activité : français (export interne).

## 23. Langues : plus de français dans les pages en anglais/arabe (2026-12-09)

- **Navigation (itinéraire)** : OpenRouteService ne gère pas l'arabe. `packages/domain/src/route-instructions.ts` (`buildRouteInstruction`, testé) fabrique les consignes fr/en/ar à partir du code de manœuvre (`type`), du nom de rue et du numéro de sortie ; `routing.server.ts` demande `language: "en"` au fournisseur et ne reprend plus son texte. Les erreurs du service d'itinéraire (`MESSAGES`) et celles du routeur tRPC (`routing.calculate`) suivent la langue de la requête.
- **Erreurs des routes `/api/*`** : `packages/i18n/src/api-messages.ts` (`translateApiMessage`, `localeFromReferer`, testés) traduit le champ `message` des réponses JSON d'erreur ; `server.ts` (`localizeApiError`) l'applique selon la langue du `Referer` (`/en`, `/ar`). Une phrase absente du dictionnaire reste telle quelle : **toute nouvelle phrase d'erreur d'API doit être ajoutée au dictionnaire**. Les routes `/api/auth/*` (Better Auth) ne sont pas touchées.
- Restent en français par choix : en-têtes du CSV du journal d'activité (export interne) et les noms de lieux/villes/quartiers (données).

### 23 bis. Noms de zones et de catégories dans la langue de la page

- Table `geo_name_translations` (migration `0031` appliquée en production le 2026-12-10, 251 lignes : régions, départements, villes ; arabe et anglais) alimentée par GeoNames + Wikidata (voir `seed/ATTRIBUTION.md`). Couverture arabe réelle : 7 régions sur 8, 50 départements, 39 villes sur 206 ; **les communes et quartiers n'ont aucun nom arabe**. Ne jamais inventer ni traduire à la machine un nom manquant.
- `search.places`, `search.suggest` et `places.byId` acceptent `locale` (optionnel). `createD1PlaceRepository` enveloppe le dépôt de base et applique `localizeZoneNames` : nom de catégorie (`category_translations`), ville et région (`geo_name_translations`, par nom d'origine). Sans traduction ou en cas d'erreur de lecture, le nom d'origine reste. Avant ce correctif, le nom de catégorie des résultats était toujours en français.
- Les noms de lieux ne sont pas traduits (seules 197 fiches sur 19 340 ont un nom arabe, 178 un nom anglais) ; piste : afficher ce nom quand il existe et permettre aux modérateurs d'en ajouter un.

## 24. « Ma position » = carte seule + partage + position en direct (2026-12-12)

- Le bouton « Ma position » (accueil) n'affiche plus de liste de résultats : mode `mapOnly`, position fraîche, carte centrée sur le point exact (zoom 17), boutons de partage. Toute nouvelle recherche (`navigateSearch`) quitte ce mode.
- Décision du propriétaire : l'itinéraire reste celui d'UPK (pas de Google Maps, pas de lien Play Store). Ne pas rajouter de bouton Google Maps.
- Partage (`components/location-share.tsx`, liens purs `packages/domain/src/map-links.ts`) : WhatsApp (`wa.me`), partage système, copie du lien UPK (`/{locale}/position?lat=&lng=`). Fiche d'un lieu : partage du lien de la fiche.
- Position en direct : migration `0035_live_shares.sql` (appliquée en prod via MCP + `d1_migrations`), `liveShare.start/update/stop/get` (`packages/api/src/router.ts`), dépôt `createD1LiveShareRepository`. Lien temporaire 1 h, id public (lecture) + clé d'écriture stockée hachée SHA-256, arrêt à tout moment ; une fois arrêté/expiré la dernière position n'est plus renvoyée. Pages `/{locale}/position` et `/{locale}/position/{id}` (noindex, relecture toutes les 5 s). Limitation : la mise à jour dépend du navigateur ouvert (écran allumé) ; pas de suivi en arrière-plan.
- Nouveaux messages d'erreur ajoutés au dictionnaire `api-messages.ts`.
- Mise à jour 2026-12-12 : la carte « Ma position » est en plein écran (bouton Fermer) ; un seul bouton « Partager » ouvre un menu (position exacte / position en direct 1 h) puis le menu de partage du téléphone (`navigator.share`) ; sans lui (ordinateur) : WhatsApp + copier le lien.

## 25. Plus de carte sur la page de résultats (2026-12-12)

Décision du propriétaire : la page d'accueil/résultats n'affiche **aucune carte intégrée** (elle apparaissait/disparaissait et gênait). La carte n'existe qu'en **plein écran** : après « Itinéraire » (fiche d'un lieu ou page de position partagée) et après « Ma position » (`mapOnly`). Ne pas réintroduire de carte à côté de la liste. Tests : `e2e/home.spec.ts` « page de résultats sans carte ».

## 26. Cartes en MapLibre pur : rotation à deux doigts (2026-12-12)

- Demande du propriétaire : pouvoir faire pivoter la carte avec les doigts (« Ma position », itinéraire, position partagée).
- Leaflet ne sait pas tourner : `place-map.client.tsx` et `place-route-map.client.tsx` utilisent maintenant **MapLibre GL directement** (`lib/upk-basemap.ts` → `createUpkMap`). Rotation à deux doigts (ou clic droit/glisser), boussole en haut à droite pour remettre le nord en haut, pas d'inclinaison. Dépendances `leaflet`, `@maplibre/maplibre-gl-leaflet`, `@types/leaflet` retirées.
- Fond : tuiles UPK `/tuiles/niger.pmtiles`, repli automatique sur OpenStreetMap raster (même style MapLibre) si absentes ou en échec. Le tracé d'itinéraire est réajouté à chaque `style.load` (donc après repli).
- Sans WebGL, la carte ne s'affiche pas (l'ancien repli Leaflet raster n'existe plus) ; les itinéraires texte restent disponibles.
- Non vérifié sur appareil réel (sandbox sans accès à la prod / Wrangler) : à tester au doigt sur téléphone.

## 27. Partage limité à « ma position » + invitation à installer UPK (2026-12-12)

- Décision du propriétaire : seule **ma position** se partage. Plus de bouton « Partager » sur la fiche d'un lieu ni sur les pages de position reçues (`LocationShare` n'existe que sur la carte plein écran « Ma position »).
- Les pages de position partagée (`/{locale}/position`, `/position/{id}`) affichent `components/install-upk.tsx` : bouton « Installer UPK » (événement `beforeinstallprompt`, Chrome/Android), consigne « Sur l'écran d'accueil » sur iPhone, et bouton « Ouvrir UPK ». UPK est une application web installable (manifest) : aucune application Play Store n'existe. Ne pas promettre de lien Play Store.

## 29. Envoi vidéo : regex d'entiers corrigées (2026-12-12)

- Bug : dans le relais `stream-proxy` de `apps/web/src/routes/api/partners.ts`, les contrôles `/^\\d+$/` (double antislash) ne reconnaissaient jamais un nombre : chaque bloc était refusé avec « Position de transfert invalide » (HTTP 400) et la vidéo restait « en attente » dans Stream. Corrigé en `/^\d+$/` (idem Content-Length et nettoyage des messages d'erreur Stream).

## 30. Lecteur vidéo des pubs autorisé dans la CSP (2026-12-12)

- Bug : la vidéo de pub s'affichait « Ce contenu est bloqué » sur l'accueil : la CSP (`apps/web/src/start.ts`) n'autorisait en `frame-src` que Turnstile. Ajoutés : `frame-src https://iframe.videodelivery.net https://*.cloudflarestream.com` et `script-src https://embed.cloudflarestream.com` (SDK du lecteur utilisé par `ad-carousel.tsx`). Toute nouvelle intégration externe doit être ajoutée explicitement à cette CSP.

## 31. Vidéo de pub : format réel + bouton son (2026-12-12)

- La carte du carrousel (`ad-carousel.tsx`) prenait 16/9 par défaut pour une vidéo : le lecteur laissait des bandes et paraissait petit. Elle lit maintenant le format réel de la vidéo depuis son image d'aperçu Stream (`thumbnails/thumbnail.jpg`) et s'y adapte, comme pour les images.
- Le son : la lecture automatique reste **muette** (obligatoire sur mobile). Un bouton « Activer le son / Couper le son » sur la carte active contrôle `player.muted` via le SDK Stream.
- Suite : la CSP bloquait aussi les **images d'aperçu** des vidéos (`img-src`), donc la carte ne pouvait pas lire le format réel (vidéo verticale affichée avec des bandes noires) et la voisine vidéo restait vide. `https://videodelivery.net` et `https://*.cloudflarestream.com` ajoutés à `img-src`.
- Mise en page : l'espace publicitaire est remonté (en-tête d'accueil 260 → 190 px, carrousel collé sous le champ de recherche au lieu d'être poussé en bas) pour que les cartes soient entières dès le lancement.
- Carrousel : on change d'annonce en **glissant à gauche/droite** (gauche = suivante, droite = précédente), sans bouton. `touch-pan-y` laisse le défilement vertical ; le clic qui suit un glissement est ignoré ; sur une vidéo, deux zones invisibles (16 % de chaque bord, haut 70 %) captent le glissement au-dessus du lecteur sans masquer ses commandes du bas.

## 32. Envoi vidéo de pub plus tolérant aux coupures (2026-12-12)

- Une vidéo de 3 min échouait (« Connexion interrompue pendant l'envoi du bloc vidéo ») : une seule coupure sur un des nombreux blocs de 5 Mo suffisait. `ads-admin.tsx` : 10 essais par bloc (au lieu de 5), attente du retour du réseau (`online`), reprise à l'offset confirmé par Stream (HEAD) avant de renvoyer, délai par bloc 5 min, écran gardé allumé (Wake Lock) pendant l'envoi.
- `partners.ts` : `maxDurationSeconds` de la session TUS passé de 180 à 600 (une vidéo de « 3 min » dépasse souvent 180 s et était refusée).

## 33. Accueil de Ben « Parle-moi » (2026-12-13)

- Maquette validée par le propriétaire (5a). Quand la conversation est vide, le panneau de Ben (`voice-assistant.tsx`, `data-testid="ben-hero"`) affiche un fond orange/rouge plein : salutation en grand, trois exemples à dire (les trois premiers de `assistantExamples`, un clic les envoie), et un gros bouton micro blanc (`toggleListening`).
- Le bouton micro du pied de panneau n'existe qu'une fois la conversation commencée (un seul bouton « Parler à l'assistant » à la fois, requis par les tests E2E stricts).
- Rien ne change dans la logique vocale, la salutation ou l'envoi : seul l'état vide est redessiné.

## 34. Lieux du catalogue UPK dessinés sur la carte (2026-12-13)

- Constat : la carte ne montrait que les lieux OpenStreetMap des tuiles (`poi`, dès le zoom 14, noms dès 15,5) ; le catalogue UPK (D1) n'était pas dessiné, d'où moins de lieux que Google Maps.
- Nouveau : `search.mapPlaces` (tRPC, public, 120 req/min, cache 30 s) renvoie les lieux **publiés** du Niger dans la zone visible (`packages/domain/src/map-places.ts` : zone ≤ 0,6°, 300 lieux max, famille de pictogramme par catégorie). `createUpkMap` (`lib/upk-basemap.ts`, `attachCatalogLayer`) interroge cette route au déplacement (zoom ≥ 13, zone arrondie à 0,01° pour le cache) et dessine les lieux avec les mêmes pictogrammes ; un clic ouvre une bulle avec le nom et « Voir la fiche ».
- Dès que le catalogue a répondu, la couche `poi-icons` des tuiles est masquée (doublons) ; en cas d'échec elle reste visible.
- Pas de satellite pour l'instant (décision du propriétaire) : il demande un fournisseur d'images sous licence (coût), à reprendre plus tard avec les noms de rues et de lieux par-dessus (le style vectoriel le permet).

## 35. Réseau faible ou instable : requêtes robustes (2026-12-13)

- `apps/web/src/lib/resilient-fetch.ts` (utilisé par le client tRPC `lib/trpc.ts`) : délai maximum par tentative (20 s lecture, 40 s écriture), jusqu'à 4 tentatives avec attente croissante (`backoffDelayMs` du domaine, 0,8 s → 8 s) pour les **lectures GET** en cas de coupure, délai dépassé ou HTTP 502/503/504 ; hors connexion il attend l'événement `online` (20 s max). **Jamais de nouvelle tentative automatique d'une écriture (POST)** : elle pourrait être exécutée deux fois.
- `router.tsx` : React Query réessaie 3 fois (attente croissante) sauf pour une erreur définitive 4xx ; refetch au retour du réseau.
- `components/network-banner.tsx` (monté dans `$locale.tsx`) : bandeau rouge « hors connexion » ou jaune « connexion faible » selon `useNetworkQuality`, rien sinon. Test E2E `e2e/network.spec.ts`.
- Accueil : l'erreur de recherche affiche un message réseau et un bouton « Réessayer » (`results.refetch`), au lieu d'un texte fixe. Clés i18n `common.retry`, `common.errorNetwork`, `network.offline`, `network.weak` (fr/en/ar).
- Non fait (hors priorité choisie) : brouillons de formulaires hors connexion, cache des tuiles de carte, fiches lues hors connexion. La règle « aucun résultat de recherche sans GPS frais » reste inchangée.

## 36. Brouillon du formulaire de contribution (2026-12-13)

- `packages/domain/src/form-draft.ts` (testé) + `apps/web/src/lib/use-form-draft.ts` : les champs texte du formulaire « Proposer un lieu » sont gardés dans `localStorage` (`upk-draft-contribution`, écriture différée de 400 ms), relus une fois au montage (message « Votre saisie précédente a été retrouvée ») et effacés après un envoi réussi. **Jamais** gardés : coordonnées GPS (doivent être fraîches), jeton Turnstile, photos.
- Une coupure réseau à l'envoi affiche « Pas de connexion : votre saisie est gardée… » (`contribute.errorOffline`) au lieu de l'erreur générique.
- Fiches de lieux déjà ouvertes : déjà relisibles hors connexion par le service worker (pages en cache réseau d'abord, 50 max). Aucun changement.
- Non fait volontairement : cache des tuiles de carte. Les réponses PMTiles sont des plages d'octets (206), non stockables telles quelles par l'API Cache, et un cache mal lié à la version du fichier mélangerait d'anciennes et de nouvelles tuiles. À traiter à part, avec test sur appareil.
- Vitesse (mesures du build du 2026-12-13) : JS de la page d'accueil ≈ 170 ko gzip (index 109, react 30, routeur 15, accueil 14) ; polices système ; MapLibre (~1 Mo) chargé seulement à l'ouverture d'une carte ; médias de pub retenus en connexion faible.

## 37. Miniature affichée avant le démarrage de la vidéo de pub (2026-12-13)

- `ad-carousel.tsx` : la miniature Stream (`thumbnails/thumbnail.jpg?time=1s&width=480`, `data-testid="ad-video-poster"`) est posée par-dessus le lecteur et disparaît en fondu (500 ms) dès que le lecteur signale `playing` ou `timeupdate`. Filet de sécurité : retirée après 20 s si rien n'est signalé, pour laisser voir les commandes. Motif : écran blanc de plusieurs secondes sur réseau moyen/lent.
- La vidéo démarre toujours seule en réseau correct (choix du propriétaire) ; en réseau faible ou coupé elle reste retenue, et le bouton ▶ s'affiche maintenant sur la miniature au lieu d'un fond uni.
- Test : `e2e/ads.spec.ts` (miniature visible, opacité 1, SDK Stream bloqué). Aucun test sur appareil réel.
- Le titre de l'annonce n'est plus écrit sous le bouton ▶ : pour une vidéo, il reprend le nom du fichier envoyé (ex. « 500561 »), peu parlant pour le public. Il reste dans `aria-label` du bouton (accessibilité).

## 38. Bandeau réseau qui s'efface, noms des lieux du catalogue (2026-12-13)

- `network-banner.tsx` : « Connexion faible » disparaît seul après 10 s (réapparaît si la qualité change puis redevient faible) ; « Pas de connexion » reste tant que la coupure dure. Le bandeau a `pointer-events-none` : il ne bloque plus le sélecteur de langue ni les boutons placés dessous.
- `upk-basemap.ts` : les noms des lieux du catalogue UPK s'affichent dès le zoom 14,5 (`CATALOG_LABEL_ZOOM`), contre 15,5 avant (les tuiles OSM gardent 15,5). Dans les zones denses, MapLibre masque les noms qui se chevauchent (`text-optional`) : certains n'apparaissent qu'en zoomant.
- Non testé sur appareil : le seuil de zoom et la densité des noms se jugent à l'œil.

## 39. Carte « Ma position » : navigation libre et retour à la position (2026-12-13)

- Cause du blocage : à chaque mise à jour GPS, `place-map.client.tsx` recentrait la carte (`easeTo`), ce qui annulait tout déplacement de la personne.
- Maintenant : un geste de la personne (événement `movestart` avec `originalEvent`) coupe le suivi automatique (`followingRef`). La pastille bleue continue de bouger, mais la carte ne se recentre plus.
- Bouton « Ma position » (`data-testid="map-recenter"`, fr/en/ar) affiché seulement après un déplacement manuel : il recentre sur la dernière position connue (zoom au moins 16,5) et réactive le suivi. Dans la carte plein écran, il est placé au-dessus du bouton Partager (`controlsBottomClass="bottom-28"`).
- Zoom d'ouverture de la carte « Ma position » : 16,5 (`POSITION_ZOOM`, avant 17 fixe) : les noms des lieux (dès 14,5) sont lisibles sans zoomer.
- `PlaceMap` est désormais enveloppée d'un `div relative` ; la carte occupe un `div h-full w-full`. **Ne pas** utiliser `absolute inset-0` sur le conteneur MapLibre : sa feuille de style impose `position: relative` à `.maplibregl-map`, la hauteur tombe à 0 et la carte reste blanche (régression corrigée juste après 01928ce). Les boutons de zoom (+/−) n'ont pas d'`originalEvent` : ils ne coupent pas le suivi.
- Aucun test automatique ajouté (la géolocalisation simulée et le glissé sont fragiles en CI) ; vérification à faire sur appareil.

## 40. Page blanche « Failed to fetch dynamically imported module » (2026-12-13)

- Cause : après un déploiement, une page ouverte ou gardée en cache réclame un fichier JS (ex. la carte de l'itinéraire, chargée à la demande) qui n'existe plus sur le serveur. Plusieurs déploiements rapprochés rendent le cas fréquent.
- `packages/domain/src/chunk-error.ts` (testé) : `isChunkLoadError` reconnaît ces messages, `shouldAutoReload` limite à un rechargement par minute (pas de boucle).
- `apps/web/src/lib/chunk-recovery.ts` : écoute `vite:preloadError` et les rejets de promesse non gérés ; recharge la page une fois (`sessionStorage` `upk-chunk-reload-at`). Installé dans `routes/__root.tsx`.
- `components/route-error.tsx` + `defaultErrorComponent` du routeur : remplace l'écran anglais « Something went wrong! » par un message traduit et un bouton Réessayer ; pour ce type d'erreur il recharge aussi seul.
- Pas de test E2E (simuler un fichier manquant est fragile) ; vérification sur appareil après un déploiement.

## 41. Carte qui ne charge pas : la page reste utilisable (2026-12-14)

- Problème : sur connexion faible, le fichier JS de la carte (chargé à la demande) pouvait échouer ; l'erreur remplaçait toute la page par « Réessayer » seul, alors que l'itinéraire (distance, durée, étapes) était déjà calculé.
- `lib/lazy-retry.ts` : `lazyWithRetry` réessaie le chargement 4 fois (attente `backoffDelayMs`, attend le retour du réseau). Utilisé pour les trois cartes chargées à la demande (itinéraire, point partagé, « Ma position » plein écran).
- `components/map-boundary.tsx` : barrière d'erreur locale autour de la carte. En cas d'échec final, seule la carte est remplacée par « La carte n'a pas pu se charger (connexion faible)… » (`map.loadFailed`, fr/en/ar) et un bouton Réessayer qui recrée le chargement (`mapAttempt`). Le panneau d'itinéraire, les étapes et les boutons restent actifs.
- L'écran d'erreur global (§40) reste le filet de sécurité pour les autres pages.
- Test : `e2e/position.spec.ts` (fichier de carte bloqué → message + bouton, page non remplacée). Le rechargement après un déploiement (§40) reste actif.- Test E2E : `serviceWorkers: "block"` obligatoire. Sinon, après le rechargement automatique (§40), le service worker va chercher lui-même le fichier bloqué (ses requêtes échappent à `page.route`) et la carte se charge, ce qui fait échouer le test à tort.- Les E2E tournent sur `vite dev` (pas sur le build) : le fichier de la carte s'appelle `/src/components/place-map.client.tsx`, pas `/assets/…-<hash>.js`. Le blocage utilise donc une expression régulière qui couvre les deux.

## 42. Carte d'itinéraire au zoom lisible ; « Réessayer » ne lance plus de recherche vide (2026-12-14)

- `place-route-map.client.tsx` : l'itinéraire s'ouvre centré sur le départ au zoom 16,5 (`START_ZOOM`, le même que « Ma position »), au lieu d'un cadrage sur tout le tracé (zoom ~15, noms des lieux masqués). Nouveau bouton ⤢ (`data-testid="route-overview"`, `overviewRequest`) qui recadre sur tout l'itinéraire ; ◎ recentre sur la position avec un zoom d'au moins 16,5.
- Accueil : le bouton « Réessayer » de la fenêtre « position indisponible » appelait `requestFreshPosition()` sans mémoire de l'intention : après un échec de « Ma position » (carte seule), il lançait une recherche sans texte et affichait des résultats. Il rejoue désormais la même intention (`lastRequestOnlyMap`), et une recherche n'est déclenchée que s'il y a un texte, une catégorie ou une saisie (`searchTriggered`). Cause **supposée** du cas signalé (résultats sans recherche sur le téléphone d'un utilisateur) ; non confirmée : un `?q=` ou `?category=` resté dans l'URL (page rouverte, raccourci) affiche aussi des résultats, c'est voulu.
- Aucun test automatique ajouté (zoom et GPS simulés fragiles en CI).

## 43. Langue : « Retour » ne change plus la langue (2026-12-14)

- Cause : les liens FR/EN/AR (`routes/__root.tsx`) sont de simples `<a href>`. Chaque changement de langue ajoutait une entrée à l'historique, donc « Retour » du téléphone revenait à l'autre langue (« la langue change toute seule »). Ils perdaient aussi la recherche de l'adresse (`?q=…`).
- Maintenant : un clic simple fait `window.location.replace(href + search + hash)` : l'entrée courante est remplacée, la recherche est gardée. Le `href` reste présent (robots, clic long, ouverture dans un nouvel onglet).
- Conséquence voulue : après avoir changé de langue sur une page, « Retour » saute l'étape précédant le changement (l'ancienne version de la page dans l'autre langue).
- Test : `e2e/home.spec.ts` (contact → EN → Retour → accueil `/fr`, pas `/en/`). Pas de test sur appareil réel.

## 44. Audit navigation / historique (« Retour ») (2026-12-14)

Revue de tous les `navigate`, liens et chargements à la demande de `apps/web/src`.
- **Piège sur Retour (corrigé)** : l'accueil ajoutait `?lat=…&lng=…` à l'adresse avec un `navigate` normal. « Retour » ramenait à `/fr` sans position, qui la rajoutait aussitôt : impossible de quitter le site avec Retour. Maintenant `replace: true` (`routes/$locale/index.tsx`). Même correction quand on efface la zone de recherche (ne crée plus d'entrée).
- **Connexion (corrigé)** : après une connexion réussie, `navigate` ajoutait une entrée ; Retour ramenait au formulaire de connexion. Les cinq redirections de `connexion.tsx` utilisent `replace: true`.
- **Langue (§43)** : déjà corrigé.
- **Chargement de MapLibre/PMTiles (corrigé)** : `createUpkMap` importait `maplibre-gl`, `pmtiles` et son CSS sans nouvelle tentative ; sur connexion faible une carte pouvait rester blanche. Utilise maintenant `retryAsync` (3 tentatives).
- **Vérifié, rien à changer** : liens `/fr` écrits en dur (uniquement `hreflang`/`x-default` du SEO, voulu) ; aucun `history.back/push` ni `location.href` direct ; déconnexions et redirections d'admin déjà en `replace`.
- **Constat non traité (décision produit)** : `/` et `start_url` du manifeste redirigent toujours vers `/fr`. Une personne qui a choisi l'arabe ou l'anglais retrouve le français en rouvrant l'application. Mémoriser la langue choisie demanderait un choix de conception.
- Tests : `e2e/home.spec.ts` (Retour depuis l'accueil quitte le site).

## 45. Langue mémorisée (2026-12-14)

- `packages/domain/src/locale-preference.ts` (testé) : cookie `upk_locale` (1 an, `Path=/`, `SameSite=Lax`), `parseLocaleCookie`, `localeCookieString`.
- Écrit au clic sur FR/EN/AR (`routes/__root.tsx`, clic simple seulement). Lu côté serveur et client par `lib/preferred-locale.ts` (`createIsomorphicFn`) : `routes/index.tsx` redirige `/` vers la langue mémorisée (français si aucune). Les adresses explicites (`/fr`, `/en`, `/ar`, liens partagés, Google) ne sont **jamais** redirigées.
- Application installée : `start_url` du manifeste reste `/fr` (utilisé hors connexion par le service worker, qui ne met pas en cache la redirection de `/`). Au lancement en mode `standalone`, si `pathname === "/fr"` sans recherche et si une autre langue est mémorisée, `__root.tsx` fait `location.replace` vers cette langue, une fois par session (`sessionStorage` `upk-start-locale`).
- Limite : un clic avec Ctrl/Cmd ou un clic long (nouvel onglet) ne mémorise pas la langue.
- Test : `e2e/home.spec.ts` (AR puis `/` → `/ar`). Le lancement en mode installé n'est pas testé automatiquement.
- Remplace le constat de §44 « non traité ».

## 46. Audit complet (2026-12-14) : constats et corrections

Audit mené à la main (les relecteurs automatiques ont été coupés par la limite d'usage). Rien ne remplace un test sur appareil.
- **Traductions** (script de comparaison) : 255 clés identiques en fr/en/ar, aucune clé manquante, aucune variable `{x}` incohérente. Seul doublon contradictoire : `common.retry` en anglais (« Try again » puis « Retry », la dernière gagne) ; sans effet.
- **En-têtes de sécurité** (`start.ts`) : nosniff, X-Frame-Options, HSTS, Referrer-Policy, Permissions-Policy, CSP présents. Photos : chemin contrôlé (`..` refusé, préfixes limités), photos professionnelles non publiées réservées au propriétaire. `/api/poc` fermé en production. Téléversement de photos de lieu : jeton de proposition + limite de débit + type et taille contrôlés (le type vient de l'en-tête du navigateur, pas du contenu : risque faible car servi avec ce type et `nosniff`).
- **Corrigé** (réseau faible) :
  - Connexion, inscription, code, réinitialisation : une coupure affichait « Connexion impossible. Vérifiez vos informations », ce qui faisait croire à un mauvais mot de passe. Elle affiche maintenant le message réseau (`common.errorNetwork`). Nouvelle fonction `isNetworkFailure` (`lib/resilient-fetch.ts`).
  - Page d'un lieu : l'erreur n'avait aucun bouton ; ajout de « Réessayer ».
  - Formulaire de contribution : le message « pas de connexion, saisie gardée » ne s'affichait que si le téléphone se déclarait hors ligne ; il couvre aussi les délais dépassés.
- **Non traité** : voir le message de fin de l'audit dans la conversation (points à décider).

## 47. Dézoom : carte vide (2026-12-14)

- Constat (capture d'un téléphone, zoom très reculé) : fond gris avec la mer Méditerranée, quelques noms de villes (Agadez apparaît deux fois), aucun relief ni frontière. Les tuiles UPK ne dessinent le terrain, les routes (zoom ≥ 8) et les lieux (zoom ≥ 14) qu'au Niger ; reculer plus loin ne montre que de l'eau et des noms.
- `upk-basemap.ts` : `minZoom: 5` (le Niger entier tient à l'écran) et `maxBounds` `[[-4, 8], [20, 27]]` : on ne peut plus dériver au-dessus de la mer ou loin du pays. S'applique à toutes les cartes (y compris le repli OpenStreetMap).
- `packages/domain/src/map-style.ts` : couche `boundary` (frontières, `admin_level` ≤ 4, pointillés gris) pour donner un repère en dézoomant. Sans effet visible si les tuiles n'ont pas la couche `boundary` : à vérifier sur appareil ; sinon il faudra l'ajouter au fichier PMTiles.
- Non traité : le doublon « Agadez » (couche `place` affiche la ville et la région du même nom). Un filtre par classe de lieu demande de connaître les classes du fichier de tuiles.

## 48. Contour du Niger en dézoomant ; doublon des régions (2026-12-14)

- Constat : l'aperçu `docs/maps/niger-pays.png` confirme que les tuiles Planetiler (extrait Geofabrik du Niger) n'ont presque aucun contenu à faible zoom : quelques polygones verts, de rares routes, des noms. Aucune frontière visible. Le fichier PMTiles n'est pas accessible depuis le bac à sable : l'existence de la couche `boundary` (ajoutée au style en §47) n'est pas vérifiée.
- `GET /api/niger-outline` (`routes/api/niger-outline.ts`) : renvoie le contour ADM0 du Niger lu dans `admin_boundaries` (COD-AB IGNN, CC BY-IGO, 31 ko, `id = ne-adm0-ne`), en GeoJSON, cache public 24 h. Aucune donnée inventée ; aucun fichier ajouté au dépôt.
- `upk-basemap.ts` `attachNigerOutline` : chargé une seule fois, seulement quand le zoom passe sous 9 ; ajoute un fond clair du pays (sous `landcover`, donc sous l'eau et les routes) et une ligne grise de frontière (sous les routes). Seulement avec le fond vectoriel UPK (le repli OpenStreetMap dessine déjà les frontières). En cas d'échec du chargement, nouvelle tentative au prochain zoom.
- `map-style.ts` : la couche `place` exclut la classe `state` : « Agadez » (région) ne double plus « Agadez » (ville), les villes restent. Les noms de régions qui ne sont pas aussi des villes ne s'affichent donc plus.
- `routeTree.gen.ts` régénéré (nouvelle route).
- Aucun test automatique (la D1 locale d'E2E peut ne pas contenir l'ADM0) ; à vérifier sur appareil.


## 49. Satellite Sentinel-2 : diagnostic et correctifs (2026-12-17)

Rien n'est publié sur R2 ; Satellite et Hybrid restent désactivés.

- Diagnostic : `infra/satellite/diagnose_tile.py` + workflow manuel `satellite-diagnose.yml` (workflow_dispatch, lecture seule). Il compare sur des tuiles z8 précises (129/118, 130/118, 131/118) : bilinéaire, moyenne, aperçus COG, offset BOA, vue native UTM, et assemblage « dernier gagne » vs médiane. Le rapport et les aperçus sont imprimés dans le journal (le téléchargement d'artefacts est bloqué pour l'agent).
- Constats mesurés : COG 10980², blocs 1024, aperçus [2,4,8,16], baseline 05.13, `scale 0.0001 / offset -0.1` déclarés. Le rééchantillonnage (bilinéaire/moyenne/aperçus) ne produit aucune bande ni aplat sur ces tuiles (écarts de luminance < 1 %).
- **Cause démontrée 1** : l'offset BOA (-1000 DN) était ignoré → images ~50 % trop claires (luminance moyenne 81 au lieu de 54) et teintes ternes. Corrigé : `dn_to_reflectance` lit scale/offset du COG.
- **Cause démontrée 2** : « dernière date gagne » créait des raccords de ton aux limites de granules. Corrigé : médiane par pixel de toutes les observations claires (indépendante de l'ordre). Affichage : gain vraies couleurs 2,5 (`TRUE_COLOR_GAIN`). Algorithme `sentinel-tile-v3` (invalide les checkpoints de reprise).
- **Non reproduit** : les bandes horizontales / aplats / traînées des anciennes tuiles 129/118 et 131/118 n'apparaissent pas avec les scènes du jour (la fenêtre de 90 jours a changé ; l'ancien artefact n'est pas récupérable). Cause non démontrée : à ne pas déclarer corrigée. Piste restante : rejouer la même sélection de scènes (manifeste figé) et passer `validate_tiles.py` sur plusieurs zones.
- Nouveau : `validate_tiles.py` (luminance, saturation, aplats, rayures) avec tests ; option `build_xyz_tiles.py --only-tiles z/x/y,...`.
- Couverture : sur ces 3 tuiles, 56,7 % de pixels clairs avec 3 scènes par tuile MGRS ; les trous sont des nuages. Augmenter `--max-per-tile` et élargir l'échantillon avant toute publication.
- Tests : `python3 -m pytest infra/satellite` (58 passés).

### 49 bis. Échantillon élargi (2026-12-17, 6 scènes par tuile MGRS, 595 scènes, z8)

- 12 tuiles demandées sur plusieurs zones, 8 produites au premier passage (les autres tombent hors du pays ou sans pixel clair). Couverture claire : 94,3 % des pixels pays de ces tuiles (91,9 % sur les 5 retestées).
- Le gain 2,5 saturait le Sahara (6 tuiles sur 8 refusées par `validate_tiles.py`). Gain ramené à **1,8** : 4 tuiles sur 5 passent ; `135/116` (Ténéré, sable très clair) reste signalée « saturated » (24 % des pixels ≥ 254) alors que l'image est visuellement correcte. Seuil ou courbe de tons (genou doux) à trancher avec le propriétaire.
- Défauts visibles restants : trous magenta = pixels classés nuage/ombre par SCL, dont du sable clair probablement mal classé (classes 8-9) ; plaques de brume/poussière plus claires dans `132/114` (la médiane n'efface pas une brume présente sur la majorité des dates).
- Non fait : mosaïque complète, zooms > 8, contrôle des frontières, publication R2.

### 49 ter. Mosaïque complète z8 (2026-12-17, 6 scènes/tuile, 595 scènes, overviews COG)

- Perf : `overview_for()` lit l'overview COG adaptée au rapport de décimation (l'ancienne lecture pleine résolution dépassait 2 h sans finir ; la mosaïque z8 complète prend maintenant 22 min). Variante `ovr_bilinear` du diagnostic = même image (écart luminance < 1 %).
- Résultat : 75 tuiles produites sur 120 candidates, 3 509 822 pixels pays (même total que le préflight initial), 3 178 537 clairs = **90,56 %** (contre 62,76 % avant, 3 scènes/tuile et sans offset ni médiane). 0 tuile refusée par `validate_tiles.py` ; luminance médiane 120.
- Inspection visuelle de la mosaïque (aperçu 96 px/tuile) : géographie cohérente (fleuve Niger, Aïr, Termit, lac Tchad), frontière nette, pas de bande ni d'aplat.
- Défauts restants : (1) grand trou dans le nord-est du Ténéré (fauchée sans scène claire sur la fenêtre de 90 jours) ; (2) raccord de ton vertical dans l'est (limite de fauchée) ; (3) petits trous de nuages et sable clair classé nuage ; (4) pas de test z > 8 ni de contrôle des tuiles produites hors pays.
- Publication R2 : non faite. Pas d'activation Satellite/Hybrid.

### 49 quater. Cause du trou NE et résultat (2026-12-17, 1 343 scènes, 8 par tuile MGRS)

- Cause démontrée du grand trou du Ténéré et du raccord de teinte de l'est : la découverte STAC était plafonnée à `--max-items 600` (595 scènes), donc des tuiles MGRS entières n'avaient pas toutes leurs scènes. Le workflow `satellite-diagnose.yml` prend maintenant `max_items` (2 500) ; la pagination de `discover_public_scenes.py` est proportionnelle à la limite.
- Résultat z8 : 75 tuiles, 3 509 822 pixels pays, 3 499 744 clairs = **99,71 %** (62,76 % au départ, 90,56 % avec 6 scènes/tuile et plafond 600). 0 tuile refusée par `validate_tiles.py`, luminance médiane 119,5. Inspection visuelle : plus de trou ni de raccord de teinte visible ; il reste quelques petites taches (nuages/sable clair) dans l'est.
- Coût : 2 h 20 pour 1 343 scènes ouvertes (les en-têtes de toutes les scènes sont ouverts avant le calcul) ; le cache de reprise du workflow permet de relancer l'affichage en < 10 min.
- Non fait : zooms > 8, contrôle des tuiles hors pays, publication R2, activation Satellite/Hybrid.

## 50. Refonte des tableaux de bord (2026-12-17)

- Nouveau système visuel partagé : `apps/web/src/components/dashboard/icons.tsx`
  (jeu d'icônes SVG homogène), `ui.tsx` (cartes, statistiques, badges, boutons,
  alertes, états vides, chargement, en-têtes, formulaires, modale, tableaux) et
  `shell.tsx` (`DashboardShell` : barre latérale repliable, tiroir mobile,
  navigation par rôle, pied de page compte/déconnexion).
- `apps/web/src/components/admin-sidebar.tsx` devient un wrapper mince
  (`AdminShell`) au-dessus de `DashboardShell` : mêmes conditions d'affichage
  (`isSuperAdmin`, `moderation:write`, `reports:write`, `professionals:write`,
  `content:write`) et mêmes appels `moderation.me` / `sign-out`.
- Pages migrées : modération, analytique, administrateurs délégués, supervision,
  comptes professionnels, espace délégué, espace modérateur/superviseur et
  espace professionnel. Les tableaux de bord modérateur et superviseur sont
  servis par la même page `espace-moderateur` avec des sections et des entrées
  de navigation adaptées au rôle.
- État vide explicatif ajouté pour un modérateur sans affectation, pour les
  files vides et pour les comptes professionnels sans catalogue. Aucun chiffre
  ou contenu fictif n'a été ajouté : les statistiques proviennent uniquement des
  réponses API existantes.
- Accessibilité : `aria-current`, `aria-modal`, fermeture du tiroir par Échap,
  focus initial sur le bouton de fermeture, libellés traduits, focus visible,
  cibles tactiles de 44 px minimum, tableaux à défilement horizontal contenu.
- i18n : ajout des clés `dash.*` dans `fr.json`, `en.json` et `ar.json` ;
  suppression du doublon `common.retry` de `fr.json`. Aucun texte métier codé en
  dur n'a été introduit là où une clé existe déjà ; les libellés locaux ajoutés
  dans les pages conservent les trois langues.
- Inchangé : règles métier, permissions, rôles, workflows de validation,
  affectations territoriales, migrations D1, authentification, API et
  dépendances.
- Vérifications exécutées : `pnpm lint`, `pnpm typecheck` (6 projets),
  `pnpm test` et `pnpm build` verts. La vérification visuelle E2E n'a pas pu
  être exécutée : `pnpm dev` tente d'ouvrir une session Cloudflare distante et
  exige un jeton ; aucun accès distant ni donnée de production n'a été utilisé.
  Les contrôles desktop/mobile et arabe restent à refaire après autorisation.
- Aucun déploiement, aucune migration distante, aucune donnée de production
  modifiée.

## 49 quinquies. Satellite : builds par fragments z6-z12 et procedure de publication R2 (18/12/2026)

Etat : **rien n'est publie sur R2, Satellite et Hybrid restent desactives.**

Workflows (tous manuels) :
- `satellite-build.yml` : decouverte + manifeste (`plan`), construction par fragments de colonnes (`build`, matrice, max 20, reprise par cache), assemblage + validation + apercus (`assemble`). Entrees utiles : `reuse_manifest_run` (meme manifeste => meme imagerie entre zooms et reprises deterministes), `only_shards` (relancer seulement des fragments annules ; la reprise lit le cache `sat-build-<rev>-<shard>-`). Limite GitHub : un job est coupe a ~6 h ; le cache est tout de meme sauvegarde, il suffit de relancer le fragment.
- `satellite-publish.yml` : fusionne les artefacts `tiles-*` de plusieurs runs, valide, construit `manifest.json`, puis (confirm=`PUBLISH`) envoie vers `upk-tiles/satellite/<revision>/z/x/y.webp` (jamais d'ecrasement : refuse si le manifeste de la revision existe), verifie 40 tuiles au hasard, ecrit `manifest.json` puis `satellite/current.json` en dernier. `confirm=DRYRUN` valide et affiche apercus/tuiles refusees sans aucune ecriture R2.

Resultats mesures (8 scenes par tuile MGRS, manifeste du run 50155560907, mediane par pixel, offset BOA applique, gain 1.8) :
- z6-z10 (revision `s2-z6-10`, run 50179752849) : 1310 tuiles, 83 Mo, couverture claire ~99,58 %.
- z11-z12 (revision `s2-z11-12`, runs 50195998125 + reprise 50243018834 des fragments 9,12,15,16) : z11 3604 tuiles (237 Mo), z12 14068 tuiles (917 Mo) ; couverture claire 99,576 % ; total 1,15 Go ; apercu continu, sans bandes ni plats ; fragment 15 ~11 h cumulees.
- Estimation : z13 ~3,7 Go (tient dans les 10 Go gratuits R2 avec z6-12), z14 ~15 Go (hors palier gratuit : non prevu).

Defauts restants (a traiter avant publication) :
1. ~0,4 % de trous rectangulaires/irreguliers (granules sans observation valide dans l'est, ombres de dunes classees invalides par SCL, ex. tuile 12/2184/1818).
2. Un decalage de teinte local en bord d'emprise de scene visible sur 12/2184/1818 (mediane trop peu d'observations).
3. 12/2162/1786 est un faux positif du validateur (frontiere avec ligne droite nette).
4. Cause des bandes/plats/stries d'origine non reproduite (voir §49).

Pistes : plus de scenes par tuile MGRS dans les zones a trous, SCL : ne pas rejeter les ombres de dunes (classes 2/3 a revoir), exclure la frontiere du calcul "streaks".
Publication : DRYRUN d'abord, puis `confirm=PUBLISH` apres accord du proprietaire. L'UI ne lit pas encore les tuiles satellite (activation = chantier separe, apres validation visuelle).

### 49 sexies. Publication R2 `s2-2026-12` et activation Satellite/Hybride (19/12/2026)

- Les trous de §49 quinquies avaient deux causes : (1) ombres de dunes / sable clair classes SCL 3 et 11 → desormais en repli (`FALLBACK_SCL`, algorithme `sentinel-tile-v4`) ; (2) scenes de bord d'orbite absentes des 8 retenues par secteur MGRS → reconstruction des seuls secteurs incomplets avec 24 scenes (`satellite-build.yml`, `refill_runs`). Le validateur de stries ignore desormais les bords (frontiere).
- Publication faite par `satellite-publish.yml` (run 50400253589, `confirm=PUBLISH`) a partir des runs de build 50179752849, 50195998125, 50243018834, 50298998415, 50320842913, 50346630623 (appliques dans cet ordre, le dernier l'emporte) : 18 982 tuiles, 1,23 Go, validation 0 refus, 40 tuiles relues dans R2 identiques. Objets : `upk-tiles/satellite/s2-2026-12/{z}/{x}/{y}.webp` (z6-12), `.../manifest.json`, `satellite/current.json`.
- Application : `packages/domain/src/map-imagery.ts` (revision, plan des couches) et `apps/web/src/lib/upk-basemap.ts` (`attachImagerySwitch`) ajoutent le selecteur **Plan / Satellite / Hybride** (haut droite, sous les boutons de zoom, choix memorise en localStorage). Source raster `maxzoom 12` : au-dela, l'image est agrandie (resolution d'origine 10 m ; z13/z14 non construits). Les erreurs de tuiles satellite (404 hors du Niger) ne declenchent pas le repli OSM.
- Pour changer de revision : publier une nouvelle revision (jamais d'ecrasement) puis modifier `UPK_SATELLITE_REVISION`.
- Restant : leger decalage de teinte local en bord de scene (ex. 12/2184/1818), z13+ non construit, verification en production depuis un navigateur (le bac a sable n'atteint pas universpk.com).

### 49 septies. Style du plan enrichi (19/12/2026)
`packages/domain/src/map-style.ts` : sable/bois/prairie/cultures/roche par classe de `landcover` (le Niger est surtout du sable), hierarchie routiere (trunk/motorway orange, primary-tertiary jaune, minor blanc des z12, chemins en pointilles z15, rail), noms d'eaux (`water_name`), villes/bourgs/villages par taille et quartiers (`place-minor` z12+). Style valide par `@maplibre/maplibre-gl-style-spec` (0 erreur) ; **non verifie visuellement sur les vraies tuiles** (le bac a sable n'y a pas acces) : a regarder sur un telephone. Couches masquables par le selecteur de fond : `IMAGERY_MANAGED_LAYERS` (map-imagery.ts).
OpenAerialMap : seulement ~12 jeux de donnees sur tout le Niger (dont de minuscules zones pres de Niamey, ~1 km2), donc inutilisable comme fond.

### 49 octies. Selecteur Satellite/Hybride masque (19/12/2026)
Decision du proprietaire : masquer Satellite et Hybride tant qu'une source d'image nette n'est pas choisie (Sentinel-2 = 10 m/pixel, flou de pres). Drapeau `UPK_IMAGERY_SWITCH_ENABLED = false` dans `packages/domain/src/map-imagery.ts` ; le code et les tuiles R2 `s2-2026-12` sont conserves. Piste : cle Esri / Mapbox / MapTiler (le gratuit MapTiler est non commercial ; UPK affiche des publicites : a faire confirmer par ecrit). Pas de service payant sans accord.

### Carrousel publicitaire : cadre unique 9:16 (2026-12-19)
- `ad-carousel.tsx` : toutes les cartes (centrale et voisines) ont le même cadre portrait 9:16, celui des deux vidéos validées par le propriétaire ; `object-cover` pour miniatures et images. Le lecteur Stream garde ses propres bandes si une vidéo n'est pas en 9:16 (iframe non recadrable). Remplace le cadre 16:9 (7d03fbd) et le format variable. E2E `e2e/ads.spec.ts` aligné (ratio 0,56).
- Correctif (2026-12-20) : la taille du cadre dépendait d'une mesure JavaScript (`ResizeObserver`) ; sur un iPhone, la capture montrait l'état « non mesuré » (340 px de haut, largeur 100 % − 52 px), d'où une carte presque carrée avec bandes noires. Le cadre 9:16 est maintenant calculé en CSS pur (`container-type: inline-size`, unités `cqw`, `svh`), sans mesure.

### Barre du haut et bouton retour (2026-12-20)
- `__root.tsx` : la barre fixe (météo, espace pro, langues, thème) est centrée sur tous les écrans (plus alignée à droite sur ordinateur) et se range vers le haut quand on fait défiler vers le bas ; elle revient dès qu'on remonte. Elle ne cache plus les boutons du contenu.
- `places/$id.tsx` : « ← Rechercher » devient un bouton à contour, couleur principale, 44 px de haut minimum.

### Noms des lieux sur la carte (2026-12-20)
- `map-style.ts` (couche `poi-icons`) et `upk-basemap.ts` (couche `upk-catalog-icons`) : le nom s'affiche dès que le point est visible (avant : nom seulement à partir du zoom 15,5 / 14,5, et `text-optional` laissait des points sans nom). Désormais le symbole (point + nom) est masqué en entier s'il n'y a pas la place ; les points sans nom (`poi`) ne sont plus tracés. Test dans `map-style.test.ts`. Non vérifié visuellement sur tuiles réelles.

### Carrousel : glissement plus sensible (2026-12-20)
- `ad-carousel.tsx` : le changement de carte se déclenche pendant le geste dès 18 px à l'horizontale (avant : 40 px et au relâchement, avec un ratio 1,2). Sur les vidéos, les zones de glissement au-dessus du lecteur font 28 % de largeur chacune et presque toute la hauteur (avant 16 % × 70 %), la barre de commandes du bas reste libre.

### Carrousel : glissement partout sur les vidéos (2026-12-21)
- `ad-carousel.tsx` : une couche transparente couvre toute la vidéo active sauf les 64 px de commandes du bas ; elle laisse glisser partout (le lecteur Stream, dans un iframe, captait les doigts). Un toucher lance/met en pause via le SDK Stream ; un bouton ▶ central s'affiche en pause. Remplace les deux bandes latérales de 28 %.

### Suggestions de recherche (2026-12-21)
- `index.tsx` : la liste de suggestions restait affichée après « Chercher » (le texte saisi correspondait toujours à la dernière suggestion, et le délai de 180 ms pouvait la rouvrir). `dismissedInput` mémorise le texte lancé : plus de suggestions tant qu'on ne le modifie pas (Entrée/bouton, choix d'une suggestion, dictée vocale). Tests E2E ajoutés dans `home.spec.ts`.

## Rapprochement de lieux partagé (décembre 2026)

- `packages/domain/src/place-matching.ts` : module pur et testé qui décide si un lieu candidat existe déjà (`duplicate` sûr, `review` à contrôler, `new`, `rejected` pour les noms absents ou « sans nom »). Il ne modifie jamais l'existant et propose seulement des champs à compléter (`enrichment`).
- Règles : identité source identique d'abord ; même famille de catégorie ; rayon par famille (120 m par défaut, 1500 m villages) ; nom comparé après normalisation (accents, arabe, phonétique, mots génériques ignorés) ; même téléphone = signal fort.
- Mesure de la base le 21/12/2026 (lecture seule) : 20 084 lieux ; 1 768 groupes « même nom, catégorie et lieu » dont presque tous sont des « site patrimonial sans nom » (à exclure) ; 17 téléphones partagés. Les imports HOT gardent 89 936 villages, 685 écoles et 33 centres de santé en attente.
- Pas encore branché sur les scripts d'import ni sur la contribution : étape suivante = étalonner sur 200 paires réelles, puis simulation à blanc, puis lot pilote, avec accord de Ben avant toute écriture en production.

## Suivi automatique du traitement des vidéos publicitaires (décembre 2026)

- Constat : après l'envoi, Cloudflare Stream ré-encode la vidéo ; l'admin ne faisait qu'une vérification puis exigeait un clic manuel, sans état visible.
- `GET /api/partners?stream-status=<uid>` renvoie maintenant `ready`, `state` (`pendingupload`, `downloading`, `queued`, `inprogress`, `error`), `pct` (0 à 100 ou `null`) et `error`.
- `ads-admin.tsx` : les vidéos en attente de validation sont interrogées toutes les 5 s (arrêt dès qu'elles sont prêtes), avec état lisible, pourcentage et barre de progression (fr/en/ar). Le bouton manuel reste.
- Pas de test automatisé : l'espace admin des publicités n'a pas d'e2e (authentification requise). À ajouter avec un mock de `stream-status`.

## Règle définitive — géolocalisation des lieux proposés (2026-12-22)
- Une personne ne peut proposer un lieu que si elle est physiquement présente sur place et capture la position GPS réelle de son appareil au moment de la proposition.
- La précision GPS doit être de 50 m maximum ; au-delà, la proposition est bloquée.
- **Aucune sélection manuelle d'emplacement sur la carte n'est autorisée.** Ne jamais permettre de cliquer pour poser un point, déplacer un marqueur, saisir librement latitude/longitude, ni remplacer le GPS réel par une position approximative.
- La carte est réservée à la consultation et à la visualisation des lieux existants. Elle ne doit jamais servir à choisir l'emplacement d'une contribution.
- Cette règle remplace toute instruction antérieure contradictoire. Toute documentation ou implémentation qui présenterait la carte comme un outil de création/positionnement manuel doit être corrigée. Ne pas réintroduire cette possibilité sans accord explicite du propriétaire.
- Précision : l'état `pendingupload` (envoi TUS incomplet) n'est plus présenté comme « en file » ; l'admin explique qu'il faut supprimer puis rajouter le même fichier (reprise TUS via la clé locale) et affiche le code d'état Cloudflare brut pour le diagnostic.

## Retour visuel du bouton « Enregistrer les modifications » (décembre 2026)

- `ads-admin.tsx` et `site-content-admin.tsx` : le bouton s'enfonce au toucher (`active:scale-95`), affiche un spinner et « Enregistrement… » pendant la sauvegarde, puis devient vert avec « ✓ Enregistré » (2,5 s) ou rouge en cas d'échec. Double clic ignoré pendant l'enregistrement. Animations désactivées si `prefers-reduced-motion`.
- Pas de test automatisé : espace admin protégé par authentification, sans e2e.

## Retour visuel sur tous les boutons des tableaux de bord (décembre 2026)

- `DashboardShell` (cadre commun de tous les espaces : admin, supervision, modération, professionnels, délégués, espace pro, espace modérateur) installe `useButtonFeedback` : au clic, impulsion lumineuse (`data-upk-tap`) ; si l'action désactive le bouton, un petit indicateur tourne (`data-upk-working`) jusqu'à sa réactivation (30 s maximum).
- Styles dans `styles.css` sous `.upk-dashboard` : appui `scale: .95` et luminosité réduite. Désactivés avec `prefers-reduced-motion`.
- `Button` partagé : `active:scale-95` ; `aria-busy` pendant `loading`, ce qui évite le double indicateur. `data-upk-silent` exclut un bouton.
- Aucun test automatisé : ces pages exigent une connexion et n'ont pas d'e2e. À ajouter avec un faux compte.


## Comptes professionnels : accès immédiat et contrôle continu (décision du propriétaire, 2026-12-22)

- Aucun compte professionnel ne doit attendre une approbation administrative pour être accepté : après inscription, le compte est actif et le dashboard est immédiatement accessible.
- Les rubriques et modules du dashboard dépendent des choix et du type d'activité déclarés lors de l'inscription.
- L'administration doit pouvoir consulter tous les comptes professionnels, leur état, les signalements, les éléments examinés et l'historique des décisions.
- États fonctionnels : **actif**, **en alerte**, **suspendu**. La suppression est une action distincte et explicite.
- Plusieurs signalements ou un signalement sérieux concernant notamment des produits non conformes, un établissement/lieu non conforme, des informations trompeuses ou tout autre manquement peuvent déclencher l'état **en alerte**. Aucun seuil chiffré automatique n'a été décidé : ne pas en inventer.
- Les signalements ne déclenchent jamais à eux seuls une suspension ou une suppression automatique. Un administrateur étudie les faits, les éléments disponibles et la réponse du professionnel avant de décider.
- En cas de suspension, conserver un accès restreint au dashboard : consultation du motif, réponse aux signalements et demande de réexamen. Suspendre les fonctions publiques et commerciales pendant la mesure.
- Toute alerte, suspension, levée de suspension et suppression doit être motivée et inscrite dans le journal d'administration.
- Cette règle remplace les anciennes consignes de validation préalable du compte professionnel. Elle ne prouve pas que le comportement est déjà implémenté : vérifier le code et les tests avant toute affirmation de disponibilité.


### Réponses aux signalements et demandes de réexamen
- Le professionnel consulte les signalements liés à ses lieux, leur motif, leur description et leur état de traitement depuis son tableau de bord.
- Il peut transmettre une réponse écrite ou demander formellement un réexamen, y compris lorsque son compte est suspendu.
- Les réponses et demandes de réexamen sont historisées séparément des signalements ; elles ne ferment ni ne modifient automatiquement le signalement.
- L’administration doit consulter ces éléments avant toute décision. Un signalement, une réponse ou une demande de réexamen ne déclenche jamais automatiquement une suspension ou une suppression.
- Chaque demande formelle de réexamen possède un suivi administratif distinct : `pending` (à examiner), `examined` (examinée), `accepted` (acceptée) ou `rejected` (refusée).
- Toute décision administrative de réexamen exige une réponse écrite de 5 à 2 000 caractères ; l’état, la réponse, l’auteur et la date sont historisés et visibles par le professionnel.
- L’acceptation d’un réexamen ne réactive jamais le compte automatiquement. La réactivation demeure une action administrative séparée et explicite.
- Migration correspondante : `0045_professional_review_decisions.sql`.

## Revue des comptes professionnels et mise en production (23/12/2026)

- Migrations 0041 à 0048 appliquées en production après sauvegarde R2 (workflow « Backup and migrate production D1 »). 0041 ne concernait qu'une seule candidature professionnelle ; 0042 à 0048 ajoutent colonnes et tables vides.
- Revue : accès limités aux lieux du professionnel (`owner_id`), contrôle d'origine, longueurs bornées, aucune suspension ou suppression automatique. Ajout d'une limite de 20 messages par professionnel et par 24 h dans `/api/professional-reports` (réponse 429).
- Pas de test automatisé pour cette limite (la route n'a pas de test d'intégration).

## Propositions de lieu : publication immédiate (vérifié le 23/12/2026)

- `contribution-repositories.ts` : une proposition est créée en `valide` + `a_verifier`, `actif = 1` : publiée sans approbation.
- Elle apparaît dans la file de modération (statut `valide` + `a_verifier`, source `soumission_utilisateur`) et dans la recherche.
- Carte : `mapPlaces` lit la base en direct (pas de cache HTTP). Les propositions non revues passent en tête du tri pour ne pas être coupées par la limite de 300 lieux dans une zone dense.
- Pas de test sur l'ordre SQL (le dépôt n'a pas de test d'intégration D1 pour cette requête).

## Fluidité de l'accueil sur réseau lent (23/12/2026)

- Vidéo de pub : le lecteur Stream ne se charge plus qu'une fois la page entièrement chargée (`load` puis navigateur au repos) et seulement si le réseau n'est pas faible ; avant, la miniature seule s'affiche (`ad-carousel.tsx`, `pageSettled`).
- Loader de l'accueil : n'attend plus la base plus de 1,5 s pour les catégories ; sans réponse, la page part sans catégories et le client les charge (`categoriesFallback`).
- Service worker `upk-v12` : l'accueil sans recherche (`/fr`, `/en`, `/ar`) est servi depuis le cache puis mis à jour en arrière-plan (réseau prioritaire au-delà de 24 h). Les pages avec `q`, `category`, `lat`, `lng` ou `radius` ne sont toujours jamais mises en cache.
- GPS (`packages/domain/src/fresh-position.ts`, testé en unitaire) : règle du propriétaire inchangée (position fraîche, haute précision, `maximumAge: 0`, aucune position approximative). Le délai passe de 15 s à 30 s par essai, avec un second essai automatique après un délai dépassé ou une position indisponible, jamais après un refus de permission. Message « recherche de la position » aussi au lancement.
- Tests : `fresh-position.test.ts` (réessai, aucun réessai après refus), `e2e/home.spec.ts` (réessai GPS vu depuis l’accueil), `e2e/pwa.spec.ts` (accueil servi hors connexion, nécessite `E2E_BASE_URL`). Non exécutés ici : pas de serveur de développement dans mon environnement.

## Noms de lieux en mode sombre (23/12/2026)

- Constat : la couche `upk-catalog-icons` (noms du catalogue UPK) avait une couleur de texte codée en dur pour le thème clair (texte gris foncé, contour blanc), d'où des lettres blanches épaisses en mode sombre.
- `upkCatalogLabelPaint(dark)` (`packages/domain/src/map-style.ts`, testé) : thème sombre = texte `#dbe4f3`, contour `#1b2434` ; thème clair inchangé ; contour réduit à 1,4 avec léger flou.
- Les noms « … sans nom » viennent des données (lieu sans nom dans la base), pas du style.

## Lieux absents de la carte dans les zones denses (23/12/2026)

- Cause mesurée (lecture seule de D1) : centre de Niamey = 784 lieux dans une zone de 0,02° (écran très zoomé), 2 803 à 0,05°, 4 961 à 0,12°. La carte n'en demandait que 300, choisis sans ordre utile, dans une zone arrondie à 0,01° (donc avec des lieux hors écran).
- `search.mapPlaces` : limite jusqu'à 1000 (`mapPlacesLimitForZoom` : 300 à z13, 500 à z14, 800 à z15, 1000 à z16+), centre d'écran facultatif ; tri : propositions non revues, vérifiés, catégories utiles (`MAP_PRIORITY_CATEGORIES`), nommés avant « sans nom », puis proximité du centre.
- Client (`upk-basemap.ts`) : zone arrondie à 0,002°, limite selon le zoom ; en cas d'échec réseau, les lieux des tuiles reviennent et un nouvel essai a lieu après 4 s (avant, la zone restait vide et les lieux des tuiles restaient masqués).
- Reste connu : les noms qui se chevauchent masquent tout le symbole (règle « jamais de point sans nom ») ; zoomer fait apparaître les voisins.
- Pas de test d'intégration SQL (D1) : requête vérifiée à la main en lecture seule (784 lieux renvoyés en 35 ms).


## 18. Accès aux espaces de modération et de supervision (2026-12-23)

Règles métier de référence, à respecter dans l'interface et dans les API :

- Tous les comptes auxquels le Super Admin attribue des responsabilités passent par « Création de compte modération ». L'approbation du compte ne lui attribue automatiquement ni rôle ni tâche.
- Un compte de modération approuvé sans rôle/responsabilité voit uniquement le message « Prochaine tâche à venir » dans son espace ; il ne voit ni lieu, ni mission, ni file générale de modération.
- L'« Espace superviseur » est exclusivement réservé aux comptes auxquels le Super Admin a explicitement attribué le rôle de superviseur. L'approbation ou le rôle de modérateur simple ne donne jamais cet accès.
- Un modérateur simple n'accède pas à l'Espace superviseur et ne voit aucun lieu par défaut. Il ne voit que les lieux explicitement affectés à son compte par le Super Admin ou un superviseur. Sans lieu affecté, aucun lieu ni file globale « Lieux à vérifier » ne doit apparaître.
- Le superviseur conserve les fonctions de supervision prévues pour son rôle : territoires, équipe, missions et lieux relevant de son périmètre.
- Le rôle (modérateur simple ou superviseur) et l'affectation des lieux sont deux décisions distinctes. Une affectation de lieu ne transforme pas un modérateur en superviseur.
- Les contrôles d'accès et le filtrage doivent être appliqués côté serveur ; masquer un lien ou une section dans l'interface ne suffit pas.

**Implémentation de l'interface/API (commits du 23/12/2026) :** `espace-moderateur.tsx` affiche l'état vide « Prochaine tâche à venir » aux comptes sans mission/lieu affecté, masque les entrées de file globale et réserve les sections/territoires de supervision au superviseur. `/api/moderator/supervision` ne renvoie les territoires de supervision qu'au superviseur et renvoie à un modérateur simple uniquement ses lieux explicitement affectés. Vérifier les contrôles serveur des routes de modération lors de toute évolution ultérieure.


### Séparation stricte des responsabilités de modération (2026-12-23)
- Un compte créé via « Création de compte modération » n'est pas automatiquement un modérateur de lieux après approbation.
- Seul un compte auquel la responsabilité explicite « Modération des lieux » (`moderation:write`) est attribuée peut figurer dans les listes de modérateurs de lieux, recevoir une affectation directe ou être membre d'une équipe de modération.
- Un compte affecté à une autre responsabilité (gestion des comptes, publicité et partenaires, traitement des signalements, gestion des professionnels ou contenu) ne doit jamais apparaître dans ces listes ni recevoir de lieux du seul fait qu'il possède un compte de modération.
- Le rôle de superviseur est distinct : il est accordé explicitement dans la supervision et n'est pas assimilé à un modérateur simple.
- Lorsqu'on retire la responsabilité « Modération des lieux » ou qu'on la remplace par une autre responsabilité, les affectations directes et missions actives de modération sont clôturées, et le compte est retiré de l'équipe de modération.
- Ces règles doivent être appliquées côté serveur dans les listes, les affectations et les accès, pas seulement masquées dans l'interface.

### Exclusivité de prise en charge des lieux (2026-12-23)
- Un lieu ne peut avoir qu'un seul responsable actif à la fois, qu'il s'agisse d'une mission de superviseur/membre d'équipe ou d'une affectation directe.
- Les migrations `0037` et `0038` imposent déjà l'unicité des missions actives et empêchent les chevauchements entre missions et affectations directes.
- La migration `0049_prevent_active_place_owner_replacement.sql` interdit de remplacer silencieusement le titulaire d'une affectation directe encore active.
- L'API d'affectation du Super Admin ne peut réactiver/remplacer qu'une affectation clôturée ; si le lieu est encore pris en charge, elle renvoie un conflit. La reprise explicite par le Super Admin reste possible via l'action dédiée `takeover_place`, qui clôt d'abord l'ancien travail dans le même batch D1.
- Une mission terminée/annulée ou une affectation clôturée libère le lieu. Les contrôles SQL restent obligatoires même si l'interface masque les actions indisponibles.
- La migration 0049 est ajoutée au dépôt ; ne pas l'appliquer à la D1 de production sans sauvegarde R2 fraîche vérifiée et autorisation distincte du propriétaire.


## UPK — Gestion évolutive des activités professionnelles (23/12/2026)

- Fichier interface : `apps/web/src/routes/$locale/espace-pro.tsx`. La sélection d'activités est désormais dans la rubrique dédiée « Gérer mes activités », distincte du formulaire « Mon établissement ».
- Le professionnel peut ajouter ou retirer des activités après inscription. L'enregistrement passe par `PATCH /api/professional-establishment`, protégé par la session professionnelle et le contrôle d'origine.
- L'API valide les identifiants de secteurs, synchronise `professional_establishments.details_json.activitySectors` et `account_applications.activity_sectors_json`, puis journalise `activities.update`.
- Les sections du dashboard et les capacités des catalogues se recalculent à partir des activités sauvegardées. Le brouillon non enregistré ne modifie pas la navigation.
- Le retrait d'une activité masque la rubrique correspondante sans supprimer les données de catalogue existantes. La réactivation permet de retrouver ces données.
- Les comptes suspendus ne peuvent pas modifier leurs activités.
- Aucun changement de schéma : pas de migration D1. Déploiement Worker requis pour rendre l'API et l'interface disponibles en production ; ne pas déployer ni modifier la D1 de production sans les contrôles de sauvegarde et autorisations en vigueur.

## Sécurité — limite de débit des écritures publiques (2026-12-24)

Audit sécurité en lecture du code. Constat : `POST /api/analytics/event` et `POST /api/partners?ad-event`
acceptaient des écritures D1 anonymes sans aucune limite (statistiques et impressions publicitaires
falsifiables, coût D1). Correctif : `allowPublicWrite()` dans `lib/request-security.server.ts`
(1 200 requêtes / 10 min par IP hachée, large exprès pour les IP mobiles partagées ; fail-open si le
limiteur tombe en panne). Réponse 429 au-delà.

Constat non corrigé (en attente de décision de Ben) : `observePlaceVariant` dans `packages/api/src/router.ts`
utilise `/^[\\p{L}\\p{M}\\s'-]+$/u` (double antislash) : la regex n'accepte presque aucun nom réel, donc
l'apprentissage de variantes de noms ne s'enregistre jamais. Pas une faille, un bug fonctionnel.
Autres points : CSP avec `script-src 'unsafe-inline'` (nécessaire au rendu TanStack Start, à durcir plus tard avec des nonces).

## Sécurité — mise à jour TanStack Start (2026-12-24)

`pnpm audit --prod` : XSS réfléchie non authentifiée critique dans les fonctions serveur TanStack Start
(`/_serverFn/*`, GHSA-qx66-fv34-fjm8). Corrigé en passant `@tanstack/react-start` 1.168.32 → 1.168.60
(`start-server-core` 1.169.39) et `@tanstack/react-router` 1.170.18 → 1.170.41 (les deux versions du
routeur doivent rester alignées, sinon le typecheck casse sur l'option `server` des routes API).
Alertes restantes : uniquement des outils de développement (serveur de dev Vite, esbuild via drizzle-kit),
non embarqués dans le Worker de production. `routeTree.gen.ts` régénéré (réordonnancement seul).

## Sécurité — authentification (2026-12-24)

Constat : better-auth ne considère l'environnement comme « production » que si `NODE_ENV === "production"`,
variable absente du Worker (seul `APP_ENV` est défini). Conséquences probables : limiteur de débit intégré
désactivé (`rateLimit.enabled` suit `isProduction`, et il est en mémoire par isolat, donc inefficace sur Workers)
et attribut `Secure` absent du cookie de session. Correctifs :
- `routes/api/auth/$.ts` : limites durables (D1, table `rate_limits`) sur les POST de connexion, inscription,
  OTP et réinitialisation : par IP (120 / 60 / 90 par 10 min, larges pour les IP mobiles partagées) et par e-mail ciblé
  (30 connexions, 15 OTP/réinit. par 10 min). Fail-open si le limiteur tombe en panne. 429 au-delà.
- `createAuth` option `secureCookies` (activée si `APP_ENV=production`) : force `Secure` via
  `defaultCookieAttributes` SANS changer le nom du cookie (aucune déconnexion des utilisateurs).
Compromis connu : 30 tentatives de connexion ratées en 10 min sur un e-mail verrouillent cet e-mail 10 min (déni de service ciblé possible, borné).
Vérifié sain : tous les handlers /api/admin et /api/moderator passent par `authorizeSuperAdmin` ou
`authorizeDelegatedPermission` ; Super Admin exige l'hôte dédié + e-mail vérifié + liste `ADMIN_EMAILS`.

## Scan de sécurité externe (2026-12-25)

Workflow `Security scan (read-only)` (manuel, `confirm_scan=true`) : ZAP baseline passif + Nuclei sans modèles
intrusifs sur https://universpk.com uniquement. Aucune écriture, aucun secret. Le journal n'affiche que
les alertes moyen et plus ; le rapport complet est un artefact conservé 1 jour. Attention : dans un dépôt
public, journaux et artefacts sont lisibles par tout compte GitHub : corriger vite et ne relancer qu'au besoin.

## Refonte de la fiche d'un lieu (2026-12-25)

Fiche `/$locale/places/$id` refaite d'après la maquette validée par Ben (style immersif) : grande photo
en tête (première photo du lieu, sinon dégradé + initiale), nom et quartier par-dessus, feuille arrondie
avec pastilles (ouvert/fermé, vérification, distance), gros bouton « Calculer mon itinéraire »
(`RoutePlanner`, version non compacte restylée), tuiles Appeler/Partager, cartes horaires (dépliables),
adresse, site web, description, galerie glissante, produits, services. Styles `.upk-place-*` dans `styles.css`
(couleurs = jetons `--upk-*`, clair et sombre ; animations CSS légères, coupées si « réduire les animations »).
Règle « ne jamais inventer » : le statut ouvert/fermé n'apparaît que si le professionnel a déclaré des horaires
hebdomadaires (`packages/domain/src/weekly-hours.ts`, fuseau Africa/Niamey, testé) ; pas de WhatsApp ni de
favori (aucune donnée ni fonction correspondante). Distance affichée seulement si `distanceM` est connue.
Attention : `opening-hours.ts` du domaine (statut OSM de l'accueil) est un autre module, ne pas le confondre.

## Recherche de produits : un résultat par établissement (2026-12-25)

- `/api/public-product-search` renvoie désormais **un seul produit par établissement** (le mieux correspondant :
  nom normalisé le plus court, puis prix le plus bas), via `ROW_NUMBER() OVER (PARTITION BY establishment_id ...)`.
  Avant, une pharmacie déclarant des centaines de produits pouvait occuper les 5 résultats à elle seule.
- Les résultats sont triés par distance et plafonnés à 50 établissements côté serveur (`MAX_PRODUCT_RESULTS`).
  L'accueil en affiche 5 puis « Voir plus d'établissements » (+5 à chaque clic) ; le compteur repart à 5 quand la
  requête ou la position change. Seuls les produits `available` d'établissements approuvés/validés comptent (inchangé).
- Cartes de résultats produit au style des cartes de lieux (`upk-result-card`, bouton « Itinéraire », « Voir la fiche »).

## Fiche d'un lieu : produit recherché en avant, liste allégée (2026-12-25)

- Les cartes de résultats de recherche de produits ouvrent la fiche avec `?produit=<texte cherché>` (paramètre
  optionnel validé par `validateSearch`, 120 caractères max). La fiche met alors **seulement les produits qui
  correspondent** en avant (titre « Produit recherché ») avec un bouton « Voir tous les produits (N) » qui déplie le reste,
  les produits recherchés restant en tête. La correspondance reprend la logique de la recherche (`normalizeProductQuery`,
  tous les mots présents dans le nom).
- Sans `produit` (ou s'il ne correspond à rien), la fiche affiche 12 produits à la fois avec « Voir plus de produits »,
  et un champ « Chercher un produit » dès qu'il y a plus de 12 produits. Le filtrage se fait dans le navigateur : le serveur
  (`/api/public-professional-details`) renvoie toujours tous les produits actifs ; à surveiller si un catalogue dépasse
  plusieurs milliers de lignes.

## Itinéraire plein écran cassé par l'animation de la fiche (2026-12-25)

- Régression introduite par la refonte de la fiche : `RoutePlanner` (vue itinéraire en `position: fixed inset-0`) était dans
  un conteneur `.upk-place-rise-3`. Une animation avec `transform` et `fill-mode: both` fait de l'ancêtre le bloc contenant
  des descendants `fixed` : l'itinéraire restait dans la page au lieu d'occuper l'écran.
- Correction : `RoutePlanner` n'a plus d'ancêtre animé, et les animations `.upk-place-rise*` utilisent `backwards`.
  Test `apps/web/src/lib/place-fullscreen.test.ts`. Règle : aucun ancêtre de `RoutePlanner` (ni d'un autre plein écran
  `fixed`) ne doit porter `transform`, `filter`, `will-change`, `contain` ou une animation conservant son état final.

## Bulle des lieux sur la carte (2026-12-25)

- La bulle MapLibre d'un lieu (`place-map.client.tsx`, `popupHtml`) reprend le style des cartes de résultats : nom en gras,
  pastille de catégorie et quartier, pastilles vérification et distance (si `distanceM` connue), boutons « Itinéraire » et
  « Voir la fiche » (fr/en/ar). Styles `.upk-map-*` et `.upk-map-popup` dans `styles.css` (jetons `--upk-*`, clair/sombre/RTL).
  Toutes les valeurs affichées sont échappées (`escapeHtml`). Aucune donnée ajoutée : seuls les champs de `PlaceSummary` servent.

## Carte aux couleurs d'UPK (2026-12-25)

- `packages/domain/src/map-style.ts` : palettes `LIGHT` et `DARK` alignées sur les jetons de `packages/ui/src/tokens.css`.
  Une première version « Sahel chaud » (fond sable) a été jugée trop jaune par Ben et remplacée le jour même.
  Clair : fond gris neutre `#f3f4f6`, rues blanches, grandes routes en rouge UPK (`#ffd3db` / liseré `#ff8fa5`, axes
  principaux `#ff5c7c` / `#c4002f`), eau bleu clair `#cde2f2`, parcs vert pâle `#d6ecd9`, textes `#0b0b0c`.
  Sombre : fond `#111113`, rues grises, grandes routes en orange UPK (`#b8451a`, axes `#ff6b35`), eau `#0c1f33`.
  Aucun jaune ni beige. Seules les couleurs changent : couches, tuiles, polices et pictogrammes de catégories sont inchangés.
- Test : le contraste des textes (villes, quartiers, rues, lieux) contre le fond doit rester ≥ 4,5:1 en clair et en sombre ;
  le test des étiquettes du catalogue vérifie la luminance (clair/foncé) et non des codes couleur figés.
- Le repli OpenStreetMap raster (tuiles UPK absentes) garde son style d'origine. Les images `docs/maps/*` ne sont pas
  régénérées. Retour arrière possible par `git revert`.

## Bulle des lieux touchés sur le fond de carte (2026-12-25)

- Il existe deux bulles : celle des marqueurs de `PlaceMap` (résultats de recherche) et celle qui s'ouvre quand on touche un nom
  de lieu du catalogue sur le fond de carte (`openCatalogPlace` dans `lib/upk-basemap.ts`). La seconde n'avait pas été restylée.
  Les deux utilisent maintenant `apps/web/src/lib/map-popup.ts` (`popupHtml`, valeurs échappées, testé).
- La bulle du fond de carte s'ouvre aussitôt avec le nom et les boutons « Itinéraire » / « Voir la fiche », puis se complète
  (catégorie, quartier, vérification) par `places.byId` ; si l'appel échoue, la bulle reste utilisable. Pas de distance : la
  position de la personne n'est pas connue à cet endroit.

## Fiche d'un lieu sur connexion faible (2026-12-26)

- Constat (capture de Ben) : tant que `/api/public-professional-details` n'a pas répondu, la fiche affichait `place.horaires`
  tel quel, donc le JSON hebdomadaire brut des professionnels, et les photos étaient des cadres blancs.
- Correctif : les horaires utilisent ceux du professionnel dès qu'ils arrivent, sinon `place.horaires` s'il est au format
  hebdomadaire (même carte « Aujourd'hui · 08:00 – 18:00 », statut ouvert/fermé compris). Un texte qui commence par `{` ou `[`
  n'est jamais affiché tel quel ; un horaire texte simple (OSM) reste affiché. Photos et produits ont un fond gris pendant
  le chargement. Test domaine : `parseWeeklyHours` refuse les horaires texte/nombre/liste.
- Non fait : squelettes de chargement pour les sections qui arrivent avec les détails du professionnel (photos, produits,
  services) ; elles apparaissent encore d'un coup quand la réponse arrive.

## Alerte Google Search Console « Pages trompeuses » (2026-12-26)

- Constat : Search Console (Problèmes de sécurité) signale « 1 problème détecté : pages trompeuses », sans URL d'exemple.
  Cause exacte inconnue (Google ne la donne pas). Pistes vérifiées :
  - Données (lecture seule de la D1 de production) : aucun texte suspect (mot de passe, bonus, casino, raccourcis, APK…) dans
    les 20 088 lieux publiés ; 1 seul lieu professionnel ; réseaux sociaux et partenaires de l'accueil vides ; les 8 publicités
    sont des vidéos Cloudflare Stream sans lien externe ; 146 sites web externes (données OSM/Overture/Wikidata) sans domaine
    manifestement douteux (à surveiller : `private-school-402-business.site`, `mdt.securité.com`, `umefuni-afrique.swiss`).
  - Envois de fichiers : types JPEG/PNG/WebP + signature vérifiés, servis avec `nosniff` : pas d'hébergement de pages tierces.
  - Faille XSS réfléchie `/_serverFn/*` (GHSA-qx66-fv34-fjm8) : corrigée le 2026-12-24 (commit `4e3680c`) ; piste plausible pour
    des pages fabriquées sur universpk.com avant ce correctif.
  - **Faiblesse trouvée et corrigée** : `robots.txt` annonçait `Allow: /` et le plan du site sur TOUS les noms de domaine servis
    par le Worker (`superadmin.universpk.com`, `*.workers.dev`), qui affichent une copie du site avec pages de connexion.
- Correctif (`apps/web/src/lib/crawl-policy.ts`, testé) : seuls `universpk.com` et `www.universpk.com` sont indexables ;
  tout autre nom reçoit `X-Robots-Tag: noindex, nofollow` et un `robots.txt` sans plan du site ; les réponses `/api/`,
  `/_serverFn/` et `/internal/` sont toujours `noindex` (en-tête posé dans `start.ts`). `robots.txt` du site public bloque
  seulement `/_serverFn/` et `/internal/` : les pages de compte/admin portent déjà `noindex` et ne doivent pas être bloquées
  (sinon Google ne voit pas le `noindex`), et `/api/photos/` reste explorable.
- À faire par Ben dans Search Console après déploiement : « Demander un examen » (la révision peut prendre plusieurs jours) ;
  vérifier si la propriété est de type « Domaine » (inclut les sous-domaines) et la date de détection. Si l'alerte revient,
  récupérer l'URL d'exemple dans Search Console et l'ajouter ici.

## 51. Page de maintenance « Circuit » (2026-12-26)

- Modèle validé par le propriétaire, dans `apps/web/src/lib/maintenance-page.ts` : HTML et CSS
  seuls (aucun script), français, anglais et arabe (RTL), langue choisie par `?lang=` ou par le
  préfixe de l'adresse, bouton vers `https://www.universpk.com`.
- Le déclenchement du mode maintenance est inchangé (§11).
- Le site vitrine (`benwahab/Vitrine-UPK`) a la même page, avec un bouton vers l'application.

## 52. Soldes sur les produits (2026-12-27)

- Demande du propriétaire : interrupteur « En solde » dans l'espace professionnel ; côté public,
  étiquette SOLDE, remise en %, ancien prix barré, nouveau prix et date de fin, sur la fiche et
  dans la recherche de produits.
- Migration `0050_product_sales.sql` (`sale_price_xof`, `sale_ends_on`), à appliquer en production
  avant le déploiement du code (workflow « Backup and migrate production D1 »).
- Date de fin facultative, incluse, à l'heure de Niamey. Règle unique : `activeProductSale`
  (`packages/domain/src/product-sale.ts`). L'API publique n'envoie jamais un solde terminé.


## 53. Modèle économique, multi-boutiques et paiements (2026-12-27)

- Référence fonctionnelle et technique : `docs/MODELE_ECONOMIQUE_FACTURATION.md`.
- Ce document est la source de vérité pour les décisions validées sur la gratuité publique, les boutiques multiples par propriétaire, les quotas indépendants (50 produits actifs gratuits par boutique, puis abonnement), les achats uniques de boutiques supplémentaires, les abonnements de capacité produits mensuels ou annuels (une seule photo par produit dans toutes les formules), les employés, les notifications exclusivement dans le dashboard et gratuites, les stocks, les statistiques agrégées et le paiement.
- Il remplace les anciennes mentions documentaires d'une seule boutique par compte, notamment l'ancienne règle de `docs/ESPACES_PROFESSIONNELS.md`. Le code actuel doit être audité : la migration 0009 impose encore un index unique sur `professional_establishments.owner_id`, et des routes supposent encore une seule boutique par propriétaire.
- Aucun paiement Ecobank/Visa n'est intégré à ce stade. Ecobank est le canal bancaire préféré, sous réserve de confirmation contractuelle de l'acquisition Visa, des cartes internationales, de l'API/webhooks et du reversement vers le compte professionnel. Ne pas confondre API Business PI-SPI et acquisition Visa e-commerce.
- Les tarifs et quotas produits sont approuvés et consignés dans `docs/GRILLE_TARIFAIRE_UPK.md` : 50 produits gratuits, Essentiel 500, Croissance 1 000 ; une photo par produit dans toutes les formules. Boutique supplémentaire : 5 000 FCFA en paiement unique ; grâce : 7 jours. Restent à préciser la politique de renouvellement/remboursement et la règle déterministe de sélection des produits visibles après expiration.
- Ce cahier documente les décisions ; il n'autorise pas à lui seul une migration D1, une transaction réelle ou l'activation d'un prestataire de paiement.


## 54. Audit d'écart du modèle économique et plan d'intégration (2026-12-27)

- Audit initial : `docs/AUDIT_ECART_MODELE_ECONOMIQUE.md`.
- Le catalogue, le stock, l'historique, l'import CSV et la recherche publique produits existent.
- Le modèle initial impose une boutique par propriétaire via l'index unique `professional_establishments.owner_id` de la migration 0009. Plusieurs routes résolvent encore la boutique par `owner_id = ? LIMIT 1`.
- Les produits disposent d'un seul champ `photo_key`; la galerie de photos de l'établissement est distincte. Ne pas confondre ces deux quotas.
- La migration 0050 concerne les soldes de produits, pas un registre de ventes.
- Aucun abonnement par boutique, achat de boutique supplémentaire, employé rattaché à une boutique ou adaptateur de paiement confirmé n'est encore opérationnel.

## 55. Inventaire D1 UPK en lecture seule (2026-12-27)

- Base Cloudflare D1 interrogée : `upk` uniquement.
- Instantané : 1 boutique, 1 propriétaire distinct, 1 produit, 1 service, 6 photos d'établissement et 1 ligne d'historique de stock.
- Aucun produit, service, photo ou historique orphelin observé ; la boutique possède un `place_id` valide.
- Conserver l'identifiant et toutes les relations de cette boutique lors de la future migration. Les chiffres sont un instantané et doivent être comparés à un nouvel inventaire juste avant migration.
- Les lectures n'ont modifié aucune donnée.

## 56. Grille tarifaire approuvée (2026-12-27)

- Source de vérité fonctionnelle : `docs/GRILLE_TARIFAIRE_UPK.md`.
- Découverte : 0 FCFA, 50 produits actifs/boutique, 1 photo/produit.
- Essentiel : 2 500 FCFA/mois ou 30 000 FCFA/an, 500 produits actifs/boutique, 3 photos/produit.
- Croissance : 5 000 FCFA/mois ou 60 000 FCFA/an, 1 000 produits actifs/boutique, 5 photos/produit.
- Annuel = 12 mensualités ; première boutique gratuite ; boutique supplémentaire = 5 000 FCFA en paiement unique ; employés inclus ; période de grâce de 7 jours.
- Après expiration : retour à Découverte, masquage des produits excédentaires sans suppression. Les notifications restent gratuites et dans le dashboard.
- La règle stable de sélection des produits visibles dans le quota gratuit reste à définir.

## 57. Configuration commerciale Super Admin — état du code (2026-12-27)

- Page existante : `apps/web/src/routes/$locale/admin/parametres-commerciaux.tsx`.
- API existante : `apps/web/src/routes/api/admin/commercial-settings.ts`.
- Source serveur : `apps/web/src/lib/commercial-config.server.ts`, qui lit la configuration `commercial_pricing` dans `site_content` et valide les trois formules.
- Les prix annuels des formules payantes sont validés à 12 fois le prix mensuel ; le champ annuel est recalculé depuis le mensuel dans l'interface.
- L'API conserve une version et un journal des publications dans `journal_admin`. Les prix et quotas ne sont toutefois pas encore appliqués par un moteur d'abonnement par boutique.
- Le catalogue et l'import appliquent actuellement le quota Découverte seulement, car aucun abonnement par boutique n'est encore modélisé. Les quotas Essentiel/Croissance ne sont pas encore effectifs tant qu'un moteur d'abonnement par boutique n'est pas implémenté. La limite fixe d'une photo doit être appliquée par l'API produit et l'API photo.

## 58. Travaux d'intégration restant à réaliser

- Multi-boutiques : adapter toutes les routes qui choisissent la boutique par propriétaire ; ajouter un sélecteur de boutique dont l'identifiant est vérifié côté serveur ; définir les rôles et permissions des employés par boutique ; ne retirer l'index unique propriétaire qu'après cette adaptation.
- Abonnements : stocker l'offre, le cycle, le prix/version acceptés, les dates de début/échéance, l'état et la période de grâce pour chaque boutique.
- Photos produit : créer une relation multi-photos et migrer la valeur existante de `photo_key` sans perte ; faire respecter le quota côté serveur.
- Quotas : centraliser l'éligibilité dans un service serveur partagé par ajout manuel, import, mise à jour, réactivation et affichage public ; masquer sans supprimer les produits excédentaires.
- Paiement : garder un adaptateur neutre tant que l'acquéreur Visa et les webhooks signés ne sont pas confirmés contractuellement au Niger.
- Le choix déterministe des produits visibles après expiration et la politique de prix des renouvellements futurs doivent être spécifiés avant d'activer la facturation.

## 59. CI et modifications récentes

- Commit `036ce86aba2bb2033ca6946b5fd1e8fa55ad2b5f` : rejet des noms de produits dupliqués dans un même import CSV.
- Le contrôle CI associé a été vérifié réussi : lint, TypeScript, tests, build et E2E.
- Cela ne signifie pas que la facturation, les abonnements ou le multi-boutiques sont déployés.
- Aucun changement D1 ni déploiement de ces fonctions commerciales n'est confirmé par cette étape.

## 60. Règle d'exécution des prochaines phases

- Le propriétaire a demandé que les migrations D1 nécessaires soient exécutées automatiquement à la fin de chaque phase autorisée, sans redemander une confirmation répétitive.
- Cette autorisation ne couvre pas les suppressions de données, les changements destructifs non prévus, l'activation de paiements réels ni les changements hors périmètre.
- Avant toute migration multi-boutiques : adapter et tester toutes les routes d'accès/autorisation par boutique, préparer sauvegarde et contrôles avant/après, puis appliquer la migration sur la base UPK uniquement.
- Aucun index d'unicité propriétaire ne doit être retiré tant que les routes ne sont pas adaptées ; une requête sans boutique sélectionnée ne doit jamais choisir arbitrairement une boutique.


### Avenant commercial approuvé — 27 décembre 2026 (intégré dans les règles de référence)

Le propriétaire a révisé les quotas : Découverte = **50 produits actifs gratuits par boutique** ; au-delà, abonnement payant requis. Essentiel reste à 500 produits (2 500 FCFA/mois ou 30 000 FCFA/an) et Croissance à 1 000 produits (5 000 FCFA/mois ou 60 000 FCFA/an). **Photos par produit : 1 / 3 / 5 selon la formule (avenant n°2).** Les abonnements payants augmentent aussi les photos par produit (3 puis 5). Une boutique supplémentaire conserve son paiement unique de 5 000 FCFA et commence avec son propre quota gratuit de 50 produits. Ces valeurs remplacent les anciennes valeurs 100 produits gratuits et 3/5 photos dans toutes les sections historiques ; les exemples, critères et plans d'intégration doivent utiliser ces limites. Les prix, la grâce de 7 jours et les autres règles approuvées ne changent pas.


## 61. Verrouillage de la limite photo (2026-12-27)

- La limite d'une photo par produit est fixe pour toutes les formules et ne doit pas être modifiable dans le dashboard Super Admin.
- `apps/web/src/lib/commercial-config.server.ts` rejette désormais toute configuration dont `photoLimit` n'est pas exactement `1`.
- `apps/web/src/routes/api/admin/commercial-settings.ts` applique la même validation serveur ; l'interface affiche le champ photo en lecture seule.
- Les API d'ajout et d'import de produits utilisent 50 comme valeur de repli Découverte, pas 100.
- Le endpoint photo existant remplace l'unique `photo_key` d'un produit ; il ne crée pas une galerie produit. Les photos de galerie d'établissement restent distinctes.
- CI déclenchée pour les commits de cette phase ; vérifier le résultat du SHA de tête avant toute conclusion. Aucun déploiement ni changement D1 n'est confirmé par cette note.


## 62. Audit préalable au multi-boutiques — 27 décembre 2026

### État du schéma constaté
- La migration historique `0009_professional_establishments.sql` décrit explicitement un établissement par propriétaire et crée `professional_establishments_owner_idx`, index unique sur `owner_id`.
- Les produits, services, photos d'établissement et journaux d'activité sont déjà rattachés à `establishment_id`. Cette structure permet l'isolation par boutique si toutes les routes utilisent un identifiant d'établissement autorisé.
- Les produits disposent actuellement d'un seul champ `photo_key`. Il ne faut pas créer de galerie produit : la règle approuvée reste une photo par produit. La galerie de photos de l'établissement est distincte.

### Routes dépendantes de l'établissement implicite
- `api/professional-establishment.ts` : plusieurs lectures et mises à jour choisissent l'établissement avec `owner_id = ? LIMIT 1`.
- `api/professional-catalog.ts` : la boutique est résolue par propriétaire ; les produits et services sont ensuite filtrés par `establishment_id`.
- `api/professional-catalog-import.ts` : même résolution implicite avant prévisualisation et import CSV.
- `api/professional-photos.ts` : même résolution implicite pour la galerie d'établissement et les photos produits.
- `api/professional-reports.ts` : les signalements sont filtrés par `places.owner_id`, sans sélection de boutique explicite.
- `espace-pro.tsx` : les appels API n'envoient actuellement aucun identifiant de boutique et l'interface affiche encore « Ce compte gère un seul établissement ».

### Garde-fous obligatoires avant migration
1. Ajouter une API de liste des boutiques autorisées et un sélecteur explicite dans le dashboard.
2. Faire transmettre un `establishmentId` explicite à chaque route qui lit ou modifie des données propres à une boutique.
3. Centraliser l'autorisation : propriétaire ou employé membre de la boutique ; vérifier le rôle et les permissions côté serveur à chaque requête. Ne jamais faire confiance à un identifiant fourni par le navigateur sans vérifier l'appartenance.
4. Adapter les routes de signalements pour rattacher la réponse à la boutique et vérifier le lien du signalement avec la boutique sélectionnée.
5. Ajouter les tests d'isolation entre deux boutiques d'un même propriétaire, entre deux propriétaires, et entre employés affectés à des boutiques différentes.
6. Seulement après adaptation et validation de toutes les routes, ajouter une nouvelle migration qui retire l'index unique propriétaire. Ne jamais modifier rétroactivement la migration 0009.
7. Prévoir une table d'abonnement par boutique et un moteur de droits serveur avant d'autoriser les quotas payants ; conserver les instantanés tarifaires des périodes déjà engagées.
8. Préparer sauvegarde D1, contrôles avant/après et plan de retour arrière avant la migration. La migration sera exécutée après que les tests et la CI du commit applicatif soient concluants.

### Statut de cette phase
Audit du code et du schéma terminé ; aucune migration multi-boutiques créée ou appliquée. L'index unique propriétaire reste intact. Le développement doit commencer par le contexte d'établissement sélectionné et son service d'autorisation partagé, pas par la suppression de l'index.

## 62. Avenant n°2 — photos 1 / 3 / 5 (2026-12-27)

- **Prévaut sur les sections 56 et 61** : plafonds photo par produit = 1 (Découverte), 3 (Essentiel), 5 (Croissance). La section 61 (« photoLimit fixé à 1 ») est obsolète.
- Produits visibles après retour à Découverte : les 50 plus anciens (création croissante, puis id).
- Abonnements activés manuellement par le Super Admin tant que le paiement en ligne n'est pas contractualisé.
- Migration 0051 (membres + fin de l'unicité propriétaire) non appliquée en production : le garde-fou de déploiement bloque jusqu'à autorisation explicite du propriétaire.


## 63. Moteur de droits par boutique — tranche 1 (2026-12-27)

- `packages/domain/src/entitlements.ts` : logique pure (formule effective, grâce, 50 produits visibles les plus anciens, fin de période en mois calendaires). Tests : `entitlements.test.ts`.
- Migration **0052** `store_subscriptions` (additive, non appliquée en production tant que le propriétaire ne l'a pas autorisée). Le prix est figé à l'activation ; l'audit passe par `journal_admin` (section `commercial`).
- `apps/web/src/lib/store-entitlements.server.ts` : `getStoreEntitlements(storeId)` (source unique des plafonds, serveur uniquement) et `publicProductVisibility` (masquage public des produits excédentaires, sans suppression).
- Appliqué à : ajout manuel et import CSV (plafond de la formule effective), recherche publique de produits, fiche publique.
- `api/admin/store-subscriptions.ts` : activation manuelle (référence de paiement obligatoire), liste, annulation motivée. Réservée au Super Admin.
- Configuration commerciale : photos par produit 1 / 3 / 5, modifiables par le Super Admin (1 à 10). **Le plafond photo n'est pas encore appliqué côté produit** : le modèle reste une seule `photo_key` par produit (tranche 2 : table `establishment_product_photos`).
- Tests D1 réels : `packages/api/src/store-entitlements.d1.test.ts` (visibilité, grâce, isolation entre boutiques et employés).
- Restent à faire : galerie multi-photos par produit, parcours « Ajouter une boutique » (5 000 FCFA, accordé par le Super Admin), blocage des employés si le propriétaire est suspendu, écran Super Admin d'activation, affichage des droits dans le tableau de bord, notifications/tâches, fiabilité et statistiques.


## 64. Galerie multi-photos par produit — tranche 2 (2026-12-27)

- Migration **0053** `establishment_product_photos` (additive). La photo principale reste dans `establishment_products.photo_key` ; la table ne contient que les photos **en plus** de la principale. Aucune donnée existante n'est déplacée.
- Plafond par boutique (1 / 3 / 5) lu via `getStoreEntitlements`, vérifié côté serveur dans `api/professional-photos.ts`. L'insertion applique le plafond dans la même instruction (`INSERT_PRODUCT_EXTRA_PHOTO_SQL`, domaine). Avec un plafond de 1, l'envoi remplace la photo principale (comportement historique).
- Supprimer la photo principale promeut la première photo supplémentaire. Toute suppression passe par la file de nettoyage R2.
- Public : `photo_urls` limité au plafond de la formule effective ; les photos au-delà (après retour à Découverte) sont conservées mais non publiées. `/api/photos/*` sert aussi les clés de la nouvelle table ; la suppression de compte les met en file de nettoyage.
- Interface : dashboard (vignettes, compteur « n / plafond », suppression) et fiche publique (vignettes cliquables).
- Tests : `product-photo-gallery.d1.test.ts` (D1 réel). `professional-accounts.test.ts` charge aussi la migration 0053.
- Migration 0053 **non appliquée** en production tant que le propriétaire ne l'a pas autorisée.


## 65. Boutique supplémentaire, écran Super Admin, collaborateurs — tranche 3 (2026-12-27)

- Migration **0054** `store_grants` : autorisation de créer une boutique supplémentaire, accordée par le Super Admin après paiement hors ligne (montant lu dans la configuration publiée puis figé). Non appliquée en production tant que le propriétaire ne l'a pas autorisée.
- `api/admin/store-grants.ts` (Super Admin) : recherche par e-mail, octroi (référence de paiement obligatoire), révocation motivée d'une autorisation inutilisée. Audit dans `journal_admin` (section `commercial`).
- `api/professional-stores.ts` : `GET` renvoie `availableStoreGrants` et `extraStorePriceXof` ; `POST` crée la boutique. Règles : propriétaire professionnel actif, **GPS relevé sur place, précision 50 m maximum, aucune pose manuelle**, position au Niger (`NE`), autorisation consommée dans le même lot (`CONSUME_STORE_GRANT_SQL`, `INSERT_EXTRA_STORE_SQL`, `LINK_STORE_GRANT_SQL`, domaine). Limitation 5 créations par heure et par compte.
- La fiche publique de la nouvelle boutique est créée par le flux existant (`GET /api/professional-establishment`), comme pour la première boutique.
- Page Super Admin `/$locale/admin/abonnements` : activation et annulation d'abonnements, octroi de boutiques, historique.
- Dashboard propriétaire : panneau « Ajouter une boutique » (relevé GPS réel, message si aucune autorisation).
- **Collaborateurs** : `authorizeProfessionalStore` refuse tout collaborateur dont le propriétaire n'a pas un compte professionnel `approved` (suspendu, en attente ou supprimé). Le propriétaire garde son accès restreint.
- Tests : `extra-store-grant.d1.test.ts` (D1 réel), cas collaborateur/propriétaire suspendu dans `store-entitlements.d1.test.ts` et `professional-store-access.test.ts`.
- Restent à faire : notifications et tâches, fiabilité des offres et rappels, statistiques agrégées, registre des ventes (non conçu), paiement en ligne (bloqué par le contrat Ecobank).

## 66. Notifications, tâches, fiabilité des offres et statistiques — tranche 4 (2026-12-28)

Migration **0055** (additive) : `professional_tasks`, `professional_alert_dismissals`, `product_search_log`. À appliquer avec l'accord distinct de Ben (sauvegarde d'abord).

- **Fiabilité** (`packages/domain/src/offer-reliability.ts`) : rappel à 7 jours, offre « à confirmer » à 14 jours sans mise à jour (`availability_updated_at`). Une offre « disponible » non confirmée depuis 14 jours (ou sans date) est exclue de `/api/public-product-search` (comparaison stricte `>` sur `offerConfirmCutoff`). Le bouton « Confirmer » (`confirm_product`) ne met à jour que cette date.
- **Meilleur prix** : `?sort=price&radius=<m>` (défaut 5 km, max 50 km). Reste optionnel ; le classement par proximité est inchangé par défaut. Une offre sans prix passe après celles qui en ont un ; aucun prix inventé.
- **Notifications** : calculées à la volée (rupture, stock faible ≤ 5 seulement si une quantité est déclarée, à confirmer, rappel, péremption ≤ 30 jours, fin d'abonnement ≤ 7 jours, grâce). Tableau de bord uniquement, aucun SMS/e-mail/push. « Écarter » masque 3 jours par utilisateur.
- **Tâches** : création par propriétaire ou collaborateur avec `establishment.write` ; affectation limitée aux collaborateurs actifs de la boutique ; un collaborateur sans `catalog.write` ne voit et ne termine que ses tâches.
- **Statistiques** (`GET /api/professional-alerts`) : visites réelles de la fiche (30 j), produits actifs/en rupture, recherches les plus fréquentes et recherches sans résultat, seuil minimal 3 occurrences, journal anonyme (aucun identifiant visiteur). **Pas de « plus vendus »** : aucun registre de ventes, l'API renvoie `salesDataAvailable: false`.
- Fichiers : `apps/web/src/lib/store-alerts.server.ts`, `routes/api/professional-alerts.ts`, `components/store-alerts-panel.tsx`, tests `packages/api/src/store-alerts.d1.test.ts` et `offer-reliability.test.ts`.
- Conséquence à connaître : tout produit déjà en ligne non mis à jour depuis 14 jours disparaît de la recherche tant que le professionnel ne le confirme pas.

### 66 bis. Alertes de demande locale (Essentiel et Croissance) — migration 0056
- Demande de Ben : informer les abonnés payants des produits très recherchés et de la zone, pour les inciter à ajouter des produits ou ouvrir une boutique.
- Migration **0056** : `cell_lat`/`cell_lng` sur `product_search_log` (position arrondie à 0,01°, environ 1 km ; jamais la position précise). À appliquer avec l'accord de Ben, après sauvegarde.
- Règles (`packages/domain/src/search-demand.ts`) : fenêtre 7 jours ; **≥ 5 recherches/jour** dans un rayon de 3 km d'une boutique pour un produit absent de son catalogue → « ajoutez-le » ; **≥ 10/jour** dans une zone à plus de 3 km de toutes les boutiques du propriétaire → « ouvrez une boutique ». Seuils modifiables (constantes). Le nom de zone est le quartier connu le plus proche (≤ 3 km).
- Réservé aux boutiques dont le plan effectif n'est pas « free » (abonnement valide ou grâce). Les boutiques Découverte ne reçoivent ni tendances ni alertes de demande (`trendsAvailable: false`).
- Les recherches enregistrées avant 0056 n'ont pas de zone et sont ignorées par ces alertes.

## 67. Boussole en temps réel sur les cartes (2026-12-28)
- Demande de Ben : boussole indiquant les 4 points cardinaux en temps réel, sur toutes les cartes, avec choix entre aiguille seule et carte qui suit le téléphone.
- `packages/domain/src/compass.ts` (calculs purs testés) : cap normalisé, point cardinal (N, NE, E, SE, S, SO, O, NO ; W/SW/NW en anglais), lissage circulaire, cap depuis `alpha/beta/gamma` (à plat : 360 − alpha corrigé de la rotation d'écran ; debout : formule W3C compensée de l'inclinaison).
- `apps/web/src/lib/map-compass.ts` : contrôle MapLibre ajouté dans `createUpkMap` (donc carte des lieux et carte d'itinéraire). Bouton 1 : active/désactive la boussole (Android : `deviceorientationabsolute` ; iOS : permission demandée au clic, `webkitCompassHeading`). Bouton 2 (visible si active) : la carte suit le téléphone ; un nouveau clic ou une rotation manuelle la remet fixe, nord en haut.
- Aucun capteur détecté en 3 secondes : message « Boussole indisponible sur cet appareil », l'aiguille ne reste pas immobile. Aucune donnée n'est envoyée au serveur. Pas de migration.
- Le cap peut dériver près de masses métalliques ou à l'intérieur ; la boussole ne remplace pas le GPS (règles de position inchangées).

## 68. Carte météo du Niger et fenêtre météo refaite (2026-12-28)
- Demande de Ben : la météo doit être « à l'image des autres cartes » ; réponses : vraie carte du Niger avec la météo, fond en dégradés UPK, boussole du vent, prévisions horaires, min/max, pression, visibilité, alertes de temps violent.
- **Carte** : `components/weather-map.client.tsx` (même `createUpkMap` que les autres cartes : fond, échelle, boussole). Un marqueur par ville (icône + température) ; toucher un marqueur sélectionne la ville. Chargée côté client seulement (`ClientOnly` + `lazyWithRetry`, règle `import-protection` sur `*.client.*`). Données : nouveau `GET /api/weather-overview` (une seule requête Open-Meteo pour les 8 villes ; une ville sans donnée est omise, jamais inventée).
- **Fenêtre** (`components/weather-panel.tsx`) : ciel en dégradé selon le code météo et le jour/la nuit (`packages/domain/src/weather-sky.ts`, aucune image à charger), boussole du vent (flèche = direction vers laquelle souffle le vent), 12 prochaines heures, min/max, humidité, précipitations, pression, visibilité.
- **API** `GET /api/weather` étendue : `current.code`, `windDirectionDeg`, `pressureHpa`, `visibilityKm` (null si absent), `hourly[]`.
- **Alertes de temps violent : non affichées.** Open-Meteo ne fournit pas d'alertes officielles pour le Niger ; aucune alerte n'est déduite ou inventée. À ajouter seulement si une source officielle fiable est identifiée.
- Aucune migration.

## 69. Boussole épurée, météo sans carte, page « Proposer un lieu » (2026-12-29)

Maquettes validées par Ben (artefact « Maquette boussole et météo UPK »).
- **Boussole** (`apps/web/src/lib/map-compass.ts`) : disque de boussole rond en haut à droite (remplace le bouton boussole de MapLibre, `showCompass: false`), pastilles N/E/S/O qui glissent le long du bord de la carte et se retrouvent dans les 4 coins à 45°, bandeau « Vous regardez vers … ». `createUpkMap` renvoie aussi `compass` ; `place-route-map.client.tsx` appelle `compass.start({ follow: true })` quand la navigation démarre (la carte suit alors le téléphone).
- **Météo** (`weather-panel.tsx`) : page plein écran (ciel UPK jour/nuit), grande température, courbe horaire, boussole du vent, 4 tuiles, 3 jours, bouton « Fermer la météo » fixe en haut. Plus de carte du Niger : `weather-map.client.tsx`, `weather-map-types.ts` et `/api/weather-overview` ont été supprimés à la demande de Ben (2026-12-29). Pas d'arc soleil (lever/coucher non fournis par l'API actuelle, rien n'est inventé).
- **Proposer un lieu** (`contribution-form.tsx`, `routes/$locale/contribuer.tsx`) : mise en forme seule (en-tête rouge UPK, 4 cartes numérotées, catégories en accordéons, bouton GPS, bouton d'envoi fixe). Aucune règle changée (GPS ≤ 50 m, Turnstile, 2 photos).

- 2026-12-29 : page « Proposer un lieu » : boutons « Accueil » et ✕ en haut de page, qui ramènent à l'accueil.

## 70. Cartes au style de la maquette 6 et Espace pro harmonisé (2026-12-29)
- Choix de Ben : on **garde l'accueil actuel** (page de recherche) ; seules les cartes changent de style. `styles.css` : boutons MapLibre ronds blancs ; carte « Ma position » plein écran (`.upk-fullmap`) avec ✕ rond, vrai logo `/upk-logo.png`, langues en haut à droite ; bouton « recentrer » en pastille centrée en bas (`place-map.client.tsx`).
- Espace pro / modérateur / admin : primitives `components/dashboard/ui.tsx` passées au même langage visuel que « Proposer un lieu » (cartes `rounded-3xl`, boutons pilule, champs `rounded-2xl`, `PageHeader` en bandeau rouge UPK) ; navigation latérale en pilules (`shell.tsx`) ; `espace-pro.tsx` : arrondis alignés. Aucune logique modifiée.
- 2026-12-29 (suite) : « Proposer un lieu » : un seul bouton texte « Retour à l'accueil » (sans icône), page décalée sous la barre fixe du haut (`pt-16`) pour qu'il soit toujours accessible. « Mon compte » (`account-settings.tsx`) et « Connexion » (variables `--auth-*` de `styles.css`) passés au rouge UPK, boutons en pilule, champs arrondis.
- 2026-12-29 (suite 2) : fond rose de « Connexion » supprimé (fond `--upk-bg` comme les autres pages, clair et sombre). Barre du haut refaite (`__root.tsx`, `weather-panel.tsx`) : carte blanche flottante, boutons de 40 px, « Proposer un lieu » en bouton rouge plein, langues en segment. Épingles de lieux : `lib/map-pin.ts` (goutte colorée + pictogramme blanc par famille de catégorie, d'après les mots du slug ; couleurs de la maquette), utilisées par `place-map.client.tsx`.
- 2026-12-29 (suite 3) : toutes les icônes de lieux de la carte (couches `poi-icons` et `upk-catalog-icons`) sont dessinées en épingles en goutte (`lib/map-pin.ts` : `pinSvg`, `familyFromIconId` ; image ajoutée dans `styleimagemissing` de `upk-basemap.ts`, `icon-anchor: bottom`). Carte « Ma position » : le logo est remplacé par une barre de recherche (`components/map-search-bar.tsx`, mêmes suggestions que l'accueil ; un choix ferme la carte et lance la recherche) ; langues sous la barre. Barre du haut : « Ajouter un lieu » (texte plus court, 10 px). Bouton « Ma position » de l'accueil en rouge plein.

## 71. Boutiques professionnelles jamais en modération ; carte de partage (2026-12-29)
- **Bug corrigé** : une boutique créée depuis l'espace pro (ex. 2e boutique) apparaissait dans « Propositions en attente » parce que sa fiche était créée `valide` + `a_verifier` (`professional-establishment.ts`, `account-applications.ts`) et que la file de modération prend `valide + a_verifier`. Règle de Ben (cf. AGENTS.md) : un compte pro n'a besoin d'aucune approbation. Maintenant : (1) nouvelles fiches pro créées en `source_fiable` ; (2) `contribution-repositories.ts` exclut `source = 'professional'` du cas `valide + a_verifier` (file, page, détail, approbation, vue superviseur) — les fiches déjà existantes disparaissent de la file **sans écriture en production**. Test : `contribution-repositories.test.ts` (« n'envoie jamais en modération une boutique professionnelle publiée »). Une fiche `a_reprendre`/`en_attente` reste modérée.
- **Partage de position** : pages `/position` et `/position/$id` : titre et description propres (fr/en/ar), image de partage dédiée `public/og-position.png` (1200×630, logo UPK + épingle, sans texte donc valable dans les 3 langues), en-tête rouge UPK. Panneau « Partager » (`location-share.tsx`) : boutons pilule, carte `rounded-3xl`.
- 2026-12-30 : bulle « Partager » (`location-share.tsx`) refaite comme les bulles de la carte : rayon 20 px, fond carte avec halo rouge discret, titre en gras avec pastille épingle, bouton rond ✕ en haut à droite (remplace « Fermer »), action principale « Ma position exacte » en rouge plein, « Position en direct (1 h) » en pastille rouge claire.
- 2026-12-30 : audit « avertissement de sécurité sans https » : le code envoie déjà `Strict-Transport-Security` (1 an, `start.ts`) et `upgrade-insecure-requests` dans la CSP ; aucune URL `http://` publique dans le code (seulement `localhost` en dev et les espaces de noms XML des sitemaps). La redirection http → https et le HSTS de premier accès se règlent dans Cloudflare (« Toujours utiliser HTTPS », HSTS, TLS minimum), décision de Ben ; non testable depuis le bac à sable. Lien avec l'alerte Search Console « Pages trompeuses » (§ du 2026-12-26) : en attente de l'examen demandé.


## 72. Avantage vidéo publicitaire Croissance et Premium (2026-12-30)

Décision approuvée par le propriétaire et consignée dans `docs/GRILLE_TARIFAIRE_UPK.md` (avenant n°5) :

- Découverte : 0 vidéo publicitaire par boutique.
- Essentiel : 0 vidéo publicitaire par boutique.
- Croissance : 1 seule vidéo active par boutique. Pour la remplacer, le professionnel supprime l'ancienne avant d'ajouter la nouvelle.
- Premium : jusqu'à 3 vidéos actives par boutique, gérées individuellement.
- Vidéos promotionnelles portrait, rattachées à chaque boutique et diffusées en streaming avec l'infrastructure Cloudflare Stream déjà utilisée.
- Toutes les vidéos boutiques rejoignent le même espace publicitaire de l'accueil que les annonces existantes. Croissance et Premium ont les mêmes règles de rotation et aucune priorité Premium.
- **Non-régression impérative :** ne modifier ni la structure, ni le format/rendu, ni le lecteur, ni la rotation, ni le comportement de l'espace publicitaire existant. Adapter/valider les vidéos entrantes pour respecter le contrat média déjà en place ; ne pas adapter l'espace publicitaire aux vidéos.
- Réutiliser l'envoi vidéo, les validations, les routes et Cloudflare Stream existants ; aucun second système de diffusion.
- Prix Premium, quotas produits/photos et autres avantages Premium non définis. Ne pas les inventer et ne pas modifier les prix déjà approuvés.
- Décision documentaire uniquement à ce stade : aucune fonctionnalité, quota applicatif, migration D1 ou configuration Cloudflare n'a été modifiée/activée.


## 73. Formule Premium fixée à 10 000 FCFA/mois (2026-12-30)

Décision approuvée par Ben, documentée dans `docs/GRILLE_TARIFAIRE_UPK.md` (avenant n°6) :
- Premium coûte **10 000 FCFA par mois et par boutique**.
- Premium comprend tous les avantages des offres Découverte, Essentiel et Croissance.
- Quotas Premium : produits illimités, 3 photos par produit, jusqu'à 3 vidéos publicitaires portrait actives par boutique.
- Les autres droits professionnels inclus dans les offres inférieures, dont la gestion des employés et les notifications/rappels gratuits, sont conservés.
- Vidéos en streaming via Cloudflare Stream, dans le même espace publicitaire existant ; mêmes règles de rotation que Croissance, aucune priorité Premium.
- Non-régression impérative : ne pas modifier la structure, le format, le lecteur, la rotation ni le fonctionnement de l'espace publicitaire. Adapter les vidéos au contrat média existant.
- Tarif annuel Premium non défini : ne pas le déduire de 12 mensualités sans validation expresse.
- Cette décision documentaire n'active pas les droits dans l'application et ne déclenche aucune migration D1 ni modification de l'espace publicitaire.

## 74. Ajout gratuit de la deuxième boutique avec Premium (2026-12-30)

Décision approuvée par Ben et consignée dans la grille tarifaire (avenant n°7) :

- Si une boutique possède un abonnement Premium actif, l'ajout de la deuxième boutique du propriétaire est exonéré des frais uniques habituels de 5 000 FCFA.
- L'avantage porte uniquement sur les frais d'ajout : la deuxième boutique reste une boutique indépendante.
- L'abonnement Premium de la première boutique ne s'étend pas à la deuxième et ne lui accorde aucun droit Premium.
- La deuxième boutique démarre avec ses propres droits Découverte (10 produits actifs, 1 photo par produit) et peut souscrire séparément à Essentiel, Croissance ou Premium.
- Chaque boutique conserve son propre abonnement, ses quotas, son échéance, son catalogue, son stock et son historique de paiement. Aucune mutualisation de droits ou de quotas.
- À partir de la troisième boutique, les frais habituels de 5 000 FCFA en paiement unique s'appliquent. Sans Premium actif sur la première boutique, les frais habituels restent applicables dès la deuxième boutique.
- Cette mise à jour est documentaire : ne pas considérer que la gratuité est déjà appliquée dans le code tant que le parcours « Ajouter une boutique » et ses contrôles serveur n'ont pas été adaptés et testés. Aucune migration D1 n'est autorisée par cette décision documentaire.
- 2026-12-30 : liens UPK dans la PWA installée : `manifest.webmanifest` ajoute `id: "/fr"` (identité inchangée pour les installations existantes), `handle_links: "preferred"` et `launch_handler.client_mode: "navigate-existing"` (un lien touché s'ouvre dans la fenêtre UPK déjà ouverte). Dépend de Chrome Android et du réglage « Ouvrir les liens pris en charge » ; WhatsApp ouvre parfois ses liens dans son navigateur intégré. Pas de Play Store : il faudrait un compte Google Play développeur de Ben, une TWA et `/.well-known/assetlinks.json` (ADR-008, v1.1).
- 2026-12-30 : performance (Ben : 3G, lenteur ressentie à l'ouverture, recherche, carte, changement de page). Audit local du build : JS chargé à l'ouverture ≈ 190 Ko compressés (cœur React/routeur/tRPC ≈ 114 Ko, le reste en partage). L'assistant vocal (≈ 26 Ko de JS) n'est plus chargé avec la page : `routes/$locale.tsx` `DeferredAssistant` (chargement paresseux après un temps d'inactivité, `lazyWithRetry`). Non mesuré (production inaccessible depuis le bac à sable) : durée réelle des requêtes de recherche D1, temps de réponse serveur de l'accueil, chargement des tuiles de carte. `defaultPreloadStaleTime: 0` (router.tsx) force un rechargement des données à chaque navigation : à évaluer avec Ben avant de changer.
- 2026-12-30 : PageSpeed mobile de `/fr` (Ben) : Performances 47, Accessibilité 84, Bonnes pratiques 92, SEO 92 ; LCP 4,0 s, TBT 5 000 ms, Speed Index 35,9 s, charge réseau 28 Mo, JS exécuté 24 s (le gros vient très probablement des vidéos publicitaires Cloudflare Stream et de leur lecteur, pas du code UPK). Décision de Ben : les vidéos pub ne se lancent seules qu'en réseau rapide ; en 3G « moyenne » comme en réseau faible, miniature + appui pour lire (`shouldHoldHeavyMedia` : tout sauf `fast`, test mis à jour). Limite : Lighthouse annonce souvent un réseau « rapide » via l'API du navigateur, donc le score PageSpeed peut peu bouger ; l'effet vise les vrais téléphones en 3G. Constats non traités : accessibilité (contraste, zones tactiles, ARIA) refusée pour l'instant par Ben ; demande de position au chargement signalée par Lighthouse (règle GPS obligatoire, inchangée) ; `robots.txt`/`llms.txt` « Failed to fetch » dans PageSpeed (à revérifier, non reproduit depuis le bac à sable).
- 2026-12-30 : navigation entre pages (demande de Ben : « très rapide sur toute la plateforme »). Cause : `defaultPreloadStaleTime: 0` jetait aussitôt les données préchargées au toucher/survol, donc chaque page rechargeait ses données au clic. Maintenant `defaultPreloadStaleTime` et `defaultStaleTime` à 30 s, `defaultPendingMs: 0`, et une barre de progression rouge en haut (`NavigationProgress` dans `__root.tsx`, animation `upk-nav-progress`, respecte « réduire les animations »). Effet possible : une fiche de lieu déjà vue peut afficher des données vieilles de 30 s au plus. `routeTree.gen.ts` régénéré (route `/api/professional-videos` manquante, faisait échouer le typecheck). Non mesuré sur téléphone réel.
- 2026-12-30 : cycle d'abonnement dans l'espace pro (demande de Ben). `describeSubscriptionCycle` (`packages/domain/src/entitlements.ts`, testé) : phases gratuit / actif / bientôt échu (≤ 7 jours) / grâce, jours restants et jours avant retour à Découverte. Affichage `components/subscription-cycle.tsx` (fr/en/ar) : état lisible (plus de « paid »/« grace »), dates de début, de fin et de retour à Découverte, compte à rebours, rappel que rien n'est supprimé ; bandeau d'alerte sur toutes les pages pour le propriétaire. Bug corrigé : `professional-commercial-offers` ignorait l'abonnement dès l'échéance passée, donc la fin de période disparaissait pendant la grâce (requête élargie à la grâce) ; l'API renvoie aussi `serverNow`. Aucun droit modifié (les droits viennent toujours de `resolveEffectivePlan`). Paiement en ligne : demandé par Ben (mécanisme complet prêt, en attente des API du prestataire, activation manuelle du Super Admin conservée) : chantier séparé, conception à valider.


## 75. Mise à jour tarifaire : Croissance 50 produits et Premium 20 000 FCFA/mois (2026-12-30)

Décision approuvée par Ben ; cet avenant prévaut sur les anciennes valeurs contradictoires des sections historiques et de l'avenant n°6/n°7 de la grille tarifaire.

- Découverte : 10 produits actifs maximum par boutique, 1 photo par produit.
- Essentiel : 30 produits actifs maximum par boutique, 2 photos par produit ; 2 500 FCFA/mois ou 30 000 FCFA/an.
- Croissance : **50 produits actifs maximum par boutique** (et non illimité), 3 photos par produit ; 5 000 FCFA/mois ou 60 000 FCFA/an.
- Premium : **20 000 FCFA/mois et par boutique**, produits **illimités** ; afficher seulement « Illimité », sans plafond numérique ; 3 photos par produit.
- Le tarif annuel Premium reste non défini.
- Avantages vidéo inchangés : Croissance 1 vidéo active, Premium jusqu'à 3.
- Deuxième boutique : frais de création offerts avec Premium actif sur la première boutique, mais deuxième boutique indépendante, démarrant en Découverte avec son propre abonnement et ses propres quotas.
- Les autres tarifs, droits et règles de séparation par boutique ne changent pas.
- Cette décision documentaire ne prouve pas une mise à jour du code ni une activation en production. Toute intégration applicative doit être vérifiée et testée séparément.

## Paiement en ligne des abonnements — mécanique prête, prestataire à brancher (2026-12-30)
- Demande de Ben : tout le mécanisme de paiement construit pour payer directement dans la plateforme, en attendant les API de mise en production ; l'activation manuelle du Super Admin (`/api/admin/store-subscriptions`) est **conservée** comme secours. Renouvellement **manuel avec rappel** (bandeau d'échéance), pas de prélèvement automatique inventé.
- Règles pures (`packages/domain/src/billing.ts`, testées) : `quoteOrder` (prix lu dans la configuration publiée, jamais dans la requête ; Premium mensuel seulement), `renewalWindow` (le renouvellement commence à l'échéance en cours), `decidePaymentEvent` (activer / échec / ignorer / rejeter : montant et devise doivent correspondre), `verifyHmacSha256` / `signHmacSha256` (temps constant).
- Base : migration `0060_online_payments.sql` (`billing_orders`, `billing_payments`, `payment_webhook_events`, unicités sur référence, transaction et événement). **À appliquer en production seulement avec l'accord distinct de Ben** (le déploiement s'arrête tant qu'elle n'est pas appliquée). Aucune donnée de carte.
- `packages/api/src/billing-repositories.ts` : `createBillingOrder`, `applyPaymentEvent` (idempotent : un rejeu ou une même transaction ne crée jamais une 2e période ; le paiement crée une ligne `store_subscriptions` `source = 'online'`), `getOrderState`. Test D1 réel : `billing.d1.test.ts`.
- Serveur web : `lib/payment-provider.server.ts` (interface `PaymentProvider`, registre **volontairement vide** : aucun faux prestataire, qui permettrait de « payer » sans payer ; `PAYMENT_PROVIDER` absent = paiement en ligne désactivé) ; `POST/GET /api/professional-checkout` (propriétaire seulement, même origine, limité à 10/heure, montant calculé serveur) ; `POST /api/payments/webhook/$provider` (corps brut, signature obligatoire, 401 sinon, 422 si incohérent, 200 si traité ou rejoué).
- Interface (`components/online-payment.tsx`) : boutons « Payer 1 mois / 1 an » seulement si un prestataire est configuré, sinon message « contactez UPK ». Au retour, l'état affiché vient du serveur (webhook), jamais de l'adresse de retour.
- **Pour brancher un prestataire** (après contrat Ecobank/iPay/Flutterwave/DPO…) : écrire son adaptateur (`createSession`, `verifyAndParseWebhook` vers `PaymentEvent`), l'ajouter au registre, définir `PAYMENT_PROVIDER` et ses clés dans les secrets Cloudflare (jamais dans le dépôt), puis tester avec un paiement réel de petit montant. Ne pas inventer le format du prestataire.
- Pas encore fait : expiration automatique des commandes `pending` (tâche planifiée), remboursements, vue admin des commandes, rappel d'échéance par e-mail (les notifications restent dans le dashboard).

## Page « Abonnements et tarifs » refaite (2026-12-31)

- Nouveau composant `apps/web/src/components/subscription-plans.tsx`, branché dans `routes/$locale/espace-pro.tsx` à la place de l'ancienne grille : bandeau rouge UPK avec phrase d'accroche (« Plus de produits, plus de photos, plus de clients qui vous trouvent. ») et 3 rappels de confiance, bascule Mensuel/Annuel, 4 cartes (Découverte, Essentiel, Croissance mise en avant « Recommandé », Premium) avec liste d'avantages, FAQ sur les objections (fr/en/ar).
- Les prix et quotas viennent de l'API (`commercial-config`), rien n'est codé en dur : un changement de tarif par le super admin se reflète sans toucher au code. Le bouton « Choisir » mène au bloc de paiement (`#online-payment`).
- Écart tranché par Ben (31 déc.) : Croissance = 10 000 FCFA/mois, 70 produits, 2 photos ; Premium = 20 000 FCFA/mois, illimité, 3 photos (avenant n°9). Voir la section suivante.
- Texte de note du cycle d'abonnement aligné sur le comportement réel (les plus anciens produits dans la limite Découverte restent visibles).

## Nouveaux tarifs Croissance et Premium (2026-12-31)

- Croissance : 10 000 FCFA/mois (120 000/an = 12 × mensuel), **70 produits**, **2 photos**, 1 vidéo. Premium : **20 000 FCFA/mois**, illimité, 3 photos, 3 vidéos. Valeurs dans `commercial-config.server.ts` et `api/admin/commercial-settings.ts` (défauts + validation).
- Visibilité publique : `buildPublicProductVisibility` donne maintenant à Premium et à Croissance **chacun leur plafond** (avant, ils partageaient celui de Croissance, ce qui n'est plus possible avec 70 vs illimité). Ordre des paramètres : découverte, premium, croissance, essentiel. Test mis à jour.
- Migration **`0061_premium_price_20000.sql`** : la contrainte CHECK de `store_subscriptions` (0058) imposait Premium = 10 000. Reconstruction de la table sans perte ; accepte 10 000 (historique) et 20 000. **À appliquer (avec sauvegarde, accord de Ben) avant que l'activation manuelle Premium à 20 000 fonctionne** ; le déploiement s'arrête tant qu'elle est en attente.
- Les abonnements Croissance/Premium en cours gardent leur prix enregistré ; seuls les nouveaux utilisent les nouveaux tarifs.

## Liens internes : garder les liens du routeur (2026-12-31)

- Les commits « SEO : liens localisés explicites » avaient remplacé `<Link>` par `<a href>` dans `site-footer.tsx`, `legal-page.tsx` et le lien « Contribuer » de l'assistant (`$locale/index.tsx`). Un `<a href>` recharge toute la page : l'historique « Retour » après changement de langue casse et l'assistant vocal repart de zéro (2 tests e2e rouges).
- `<Link to="/$locale/…" params={{ locale }}>` rend déjà un vrai `href` dans le HTML du serveur : les moteurs de recherche voient les mêmes liens. Pour un lien interne, utiliser `<Link>`, pas `<a href>`.

## Tarifs annuels et configuration commerciale pilotée par le Super Admin (2026-12-31)

- **Une seule source de vérité** : `packages/domain/src/commercial-config.ts` (types, valeurs par défaut, `parseCommercialConfig`, `readStoredCommercialConfig`, `annualPriceWithDiscount`). `commercial-config.server.ts` et `api/admin/commercial-settings.ts` l'utilisent ; plus de doublon ni de quotas « imposés par le code » (`PUBLISHED_LIMITS` supprimé).
- Le Super Admin (Paramètres commerciaux) modifie : prix mensuel et annuel de chaque formule payante (Premium compris), produits, photos, **vidéos** (nouveau champ `videoLimit`), activation d'une formule, délai de grâce, prix de la 2e boutique. Bouton « Appliquer la réduction annuelle » (500 FCFA/mois par défaut : annuel = (mensuel − réduction) × 12). Validation : annuel ≤ 12 × mensuel (0 = pas d'offre annuelle), Découverte toujours gratuite/active, photos 1–10, vidéos 0–10, grâce 0–30 j.
- Une ancienne configuration enregistrée (sans `videoLimit`) garde sa grâce et le prix de boutique supplémentaire mais reprend les formules par défaut (ses tarifs étaient imposés par le code).
- Défauts : Essentiel 2 500 / 24 000 ; Croissance 10 000 / 114 000 (70 produits, 2 photos, 1 vidéo) ; Premium 20 000 / 234 000 (illimité, 3 photos, 3 vidéos).
- Vidéos : le quota vient de la configuration (`getStoreEntitlements().videoLimit`, SQL de l'accueil dans `api/partners.ts`). `promotionalVideoLimitForPlan(plans, code)` prend maintenant la liste des formules.
- Premium annuel accepté partout (paiement en ligne, activation manuelle `api/admin/store-subscriptions.ts`) ; l'activation manuelle refuse une période dont le prix publié est 0.
- Page admin Abonnements : les montants affichés viennent de la configuration publiée. Page pro (cartes) : délai de grâce et quotas gratuits du texte/FAQ viennent aussi de la configuration, avec « vous économisez X » en mode annuel.
- Migration **`0062_free_subscription_pricing.sql`** : retire de `store_subscriptions` la contrainte « Premium = mensuel à prix fixe » (0058/0061). **À appliquer avec sauvegarde et accord de Ben avant le déploiement** (le déploiement s'arrête tant qu'elle est en attente).
- Vérifié (tests D1) : Croissance 70 / Premium illimité visibles selon le bon plafond ; après la grâce, retour à 10 produits visibles sans suppression, et réapparition au renouvellement ; Premium annuel accepté en base.


## Pourcentage de réduction annuelle affiché (2027-01-01)

- Page Abonnements (`subscription-plans.tsx`) et réglages Super Admin (`parametres-commerciaux.tsx`) affichent « −X % · vous économisez Y » pour l'annuel, calculé à partir des prix publiés (mensuel × 12 contre annuel), donc juste même si Ben change les tarifs.
- Vérifié (lecture du code et tests D1 existants) : après la grâce, la boutique retombe sur Découverte ; produits au-delà du quota masqués (`buildPublicProductVisibility`), photos plafonnées (`entitlements.photoLimit` dans `public-professional-details`), vidéos publicitaires limitées au rang de la formule effective (`partners.ts`). Rien n'est supprimé : tout réapparaît dès qu'un abonnement valide est enregistré.

## Recherche depuis la carte plein écran « Ma position » (2027-01-01)

- Avant : une recherche tapée sur la carte la fermait et ouvrait la page de résultats. Maintenant (GPS autorisé) la carte **reste ouverte** : `searchOnMap` (`routes/$locale/index.tsx`) appelle `search.places` (rayon 100 km, 10 résultats max, position GPS autorisée) et affiche les lieux en épingles ; le premier résultat est sélectionné, sa fiche s'ouvre, l'épingle rebondit (classe `upk-pin-selected`, `styles.css`, désactivé avec `prefers-reduced-motion`) et la carte s'y déplace (`focusKey` dans `place-map.client.tsx`). Plusieurs résultats : la carte cadre tous les lieux, toucher une autre épingle la sélectionne.
- Une carte en bas du plan affiche le lieu (nom, catégorie, distance) et le bouton **Itinéraire** (`RoutePlanner compact`, même calcul et même guidage que sur une fiche : itinéraire depuis la position de l'utilisateur, puis bouton « Démarrer la navigation »). « Retour » dans l'itinéraire ramène à la carte avec le lieu encore sélectionné. `RoutePlanner` prévient le parent via `onRouteChange` pour masquer les boutons de la carte pendant l'itinéraire.
- Bouton « ✕ » : premier appui = efface la recherche (épingles, carte du lieu, texte de la barre) ; appui suivant = ferme la carte. Message « Aucun lieu trouvé » / « Recherche indisponible » si besoin.
- Sans position GPS autorisée, l'ancien comportement (page de résultats) est conservé. Test e2e ajouté : `home.spec.ts` « une recherche depuis la carte garde la carte ouverte… ». Non vérifié sur téléphone réel (tuiles de carte inaccessibles depuis le bac à sable).

## Bulle de lieu sans cadre noir et navigation toujours orientée (2027-01-01)

- Le cadre noir autour du nom de la bulle venait du focus automatique de MapLibre sur le premier lien de la bulle : `focusAfterOpen: false` sur les bulles (`place-map.client.tsx`, `upk-basemap.ts`) et pas de contour de focus à la souris/au toucher.
- Navigation : dès « Démarrer la navigation », la boussole démarre et la carte suit le cap du téléphone (`place-route-map.client.tsx`). La rotation manuelle (pincement, glisser-tourner) est désactivée pendant la navigation, car elle coupait le suivi ; zoom et déplacement restent libres. Si la boussole s'arrête (capteur lent), elle est relancée toutes les 5 s. Le capteur a 6 s pour répondre (au lieu de 3). À l'arrêt de la navigation la carte redevient fixe, nord en haut. Sur iOS, l'autorisation du capteur est demandée dans le geste du bouton.

## Flèche de navigation (2027-01-01)

- Pendant la navigation, la position de l'utilisateur est une **flèche bleue à contour blanc et halo lumineux** (`createNavigationArrow` dans `lib/upk-basemap.ts`) au lieu du point bleu. Elle pointe dans le sens du téléphone : `CompassControl.onHeading` / `currentHeading` (`lib/map-compass.ts`) + rotation `cap − orientation de la carte` (`place-route-map.client.tsx`). Quand la carte suit le cap, la flèche pointe donc vers le haut. Hors navigation, le point bleu reste.

## Carrousel et carte : retouches (2027-01-01)

- Le bouton « Plein écran » ajouté au carrousel est retiré (commit annulé par `git revert`) : le lecteur vidéo en a déjà un. Le bouton du son du carrousel n'affiche plus que l'icône (libellé conservé pour les lecteurs d'écran : `aria-label` et `title`).
- Carte « Ma position » : le bouton de recentrage est plus petit (h-10, texte et icône réduits) et placé à gauche (`start-3`) au lieu du centre.

## Fond d'ambiance de l'accueil sur grand écran (2027-01-01)

- Sur ordinateur (largeur ≥ 1024 px), les bandes blanches de chaque côté du contenu centré de l'accueil reçoivent un fond discret : halos rouge UPK sur les bords et trame de points qui s'estompe vers le centre, version claire et sombre (`.upk-home-ambient` dans `styles.css`, élément posé dans `routes/$locale/index.tsx`).
- Sous 1024 px l'élément est `display: none` : mobile et tablette sont inchangés. L'élément est fixe, derrière le contenu (`z-index: -1`), sans interaction (`pointer-events: none`).

## Ben limité au tableau de bord (2027-01-01, première partie serveur)

- `packages/api/src/assistant-context.ts` : explications ajoutées pour les rubriques pro activités, boutiques, abonnements, vidéos, collaborateurs et signalements ; `isAssistantDashboardOffTopic` (recherche de lieu, météo) et `assistantOutOfScopeMessage` (refus poli + rubriques que Ben peut expliquer).
- `assistant.chat` (router) refuse ces demandes depuis tout espace non public sans appeler le modèle.
- Reste à faire : consigne stricte dans `assistant-ai.server.ts` avec les tarifs réels lus dans la configuration commerciale, et `voice-assistant.tsx` (tout passe par `assistant.chat` dans un tableau de bord, sans recherche locale ni navigation).

## Ben limité au tableau de bord (2027-01-01, suite : client et consigne)

- `voice-assistant.tsx` : depuis un tableau de bord (`isDashboardPath`), toute question passe par `assistant.chat` avec la page courante ; plus de recherche locale, de suivi de résultats ni de navigation. Seule la salutation reste locale. Champ de saisie : « Posez une question sur cette page… » (`assistant.dashboardPlaceholder`, fr/en/ar). Hors tableau de bord, rien ne change.
- `assistant-ai.server.ts` : en espace non public, consigne stricte (uniquement cette page, refus court + rubriques sinon). En espace pro, les tarifs, quotas, délai de grâce et prix de boutique supplémentaire sont lus en direct dans `getCommercialConfig()` : Ben cite donc les tarifs réellement publiés par le Super Admin.
- Accueil et pages publiques : comportement inchangé.

## Ben : voyage en bus, compagnies de transport enfin trouvées (2027-01-01)

- Cause : après « je veux voyager » puis « bus », la recherche exigeait le texte « gare routiere » dans le nom du lieu. Or les compagnies (Rimbo Transport Voyageurs, Azawad Transport, Sonef Transport Voyageurs, Nijma…) et les autogares s'appellent autrement, donc presque aucune n'était affichée.
- Correctif (`travelSearchIntent` dans `packages/domain/src/assistant.ts`) : pour bus et gare routière, aucun mot n'est exigé dans le nom ; on cherche toute la catégorie `transport` (294 lieux publiés) classée par distance depuis la position GPS. Avion et train inchangés.
- Limite connue : quelques agences de transport sont classées en « Commerce » ou « Services professionnels » dans les données OpenStreetMap (ex. « Agence de transport Sonef ») ; elles n'apparaissent pas dans cette recherche tant qu'elles ne sont pas reclassées.

## Ben : voyage en avion et justesse des recherches par secteur (2027-01-01)

- Avion : l'aéroport est enregistré « Diori Hamani International Airport » (nom anglais) et les agences de voyage, billetteries et compagnies (Air Algérie, Royal Air Maroc, Niger Airlines) sont en « Commerce ». `travelSearchIntent("plane")` lance maintenant une recherche principale (airport) plus `alsoSearch` (aéroport, agence de voyage, billets de voyage, airlines, Air Algérie, Royal Air Maroc) ; `runSearch` fusionne sans doublon : résultats principaux d'abord, puis le reste du plus proche au plus éloigné.
- Catégories équivalentes : la recherche par catégorie ne lisait qu'un seul slug. `categoryFamily` (`packages/api/src/repositories.ts`) inclut désormais, pour santé (hôpital, clinique, maternité, laboratoire, cabinet, CSI), école, hôtel, station-service, transport (gare routière, arrêt de bus, taxi), commerce, loisirs, administration et garage, les rubriques voisines. Avant, « hôpital » n'affichait pas les 59 hôpitaux.
- Reconnaissance : parking (avant : loisirs), transfert d'argent / Orange Money / Western Union / Wari (avant : banque), université (avant : école), hôtel de ville (avant : hôtel) ; les sous-types de commerce (boulangerie, boucherie, quincaillerie, épicerie, supermarché) gardent leur mot comme critère au lieu de lister tous les commerces.
- Aucune donnée de production modifiée. Reclassement des données possible plus tard, sur accord.

## Audit du 2027-01-02 et corrections

- Dépendances : `vite` 8.1.5 → 8.1.7, `@playwright/test` 1.55.0 → 1.55.1, et `overrides` dans `pnpm-workspace.yaml` (`js-yaml`, `cross-spawn`, `ws`, `minimatch`). `pnpm audit --prod` : 8 failles → 1 (esbuild ancien tiré par `drizzle-kit`, outil de développement). `pnpm audit` complet : 17 → 1 modérée, même origine.
- Photos : le contenu est vérifié par `lib/image-signature.ts` (`matchesDeclaredType`) sur les trois routes d'envoi (contributions, photos professionnelles, logos et publicités). Le type annoncé par le navigateur doit correspondre au contenu réel ; avant, la route logos/publicités ne vérifiait rien.
- Constats non corrigés (décisions ou chantiers à part) :
  - CSP : `script-src 'unsafe-inline'` à remplacer par des nonces.
  - Trois fichiers CSV de candidats Overture avec téléphones et sites d'entreprises sont suivis dans le dépôt public (`UPK-revue-candidats-Overture_2.csv`, `upk-overture-candidats-a-verifier_2.csv`, `docs/overture/verification-web.csv`) : à sortir du dépôt avec l'accord du propriétaire.
  - Pas d'alerte automatique propre quand une sauvegarde ou un déploiement échoue.
  - Aucun test d'intrusion réel (un scan passif manuel existe : workflow `security-scan.yml`).
  - Données au 2027-01-02 : 20 089 lieux publiés dont 11 445 « sans nom » (8 644 nommés), 438 avec téléphone, 1 581 avec horaires, 2 photos ; 5 comptes, 0 abonnement. Plusieurs lieux sont mal classés (agences de voyage en Commerce…) ; reclassement des données à faire sur accord avec sauvegarde préalable.
  - Accessibilité : corrections reportées par le propriétaire.

## Reclassement de 32 lieux en production (2027-01-02)

- Accord du propriétaire, sauvegarde D1 faite avant (workflow `backup-d1.yml`, run 53304475476).
- 32 lieux publiés déplacés par UPDATE gardés (ancienne rubrique + statut `valide`) : 23 agences de transport, de voyage et de pèlerinage (Hadj/Oumra) de Commerce → Transport ; 4 → Transfert d'argent ; 4 → Garage ; 1 → Restaurant.
- Faux positifs exclus : Hôtels de Ville et des Postes, Caisse Hôpital, Fédération des banques céréalières, Pharmacie traditionnelle, Rond Point Mairie Garage.
- Retour arrière : remettre `category_id` sur `commerce` (ou `services-professionnels` pour 4 lieux garage/transfert d'argent) pour ces identifiants `osm_node_…`, ou restaurer la sauvegarde.

## Alertes d'échec et scan passif (2027-01-02)

- `.github/workflows/failure-alert.yml` : quand « CI », « Deploy production » ou « UPK - D1 Backup » échoue sur main, ouvre (ou commente) une issue « Alerte : échec de … sur main » ; GitHub envoie alors un e-mail au propriétaire. Aucune donnée, aucun secret.
- Scan passif `security-scan.yml` lancé sur accord du propriétaire (ZAP baseline + Nuclei non intrusif, universpk.com uniquement).
- CSP par nonces : faisable (`createRouter({ ssr: { nonce } })` + nonce par requête + script de thème en ligne), mais non livré : impossible de vérifier sans exécution réelle, et une erreur bloquerait tous les scripts du site. À faire avec un test local (build + navigateur) puis un essai sur téléphone.
