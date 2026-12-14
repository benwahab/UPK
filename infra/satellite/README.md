# Pipeline d’imagerie satellite UPK — Niger

## Décisions d’architecture

Le traitement raster est exécuté dans GitHub Actions, sur un runner éphémère séparé du Worker UPK et du conteneur Valhalla. Il n’ajoute aucun service Cloudflare, ne modifie aucun Durable Object et n’exige aucun fournisseur de tuiles commercial.

Le catalogue de référence est le STAC officiel du Copernicus Data Space Ecosystem, collection `sentinel-2-l2a` (Level-2A Collection 1). La découverte des scènes est faite par `discover_scenes.py`, avec le polygone exact du Niger dans le champ STAC `intersects`. Les actifs et leurs URL sont lus dans chaque item STAC ; aucune URL d’actif n’est construite à partir d’un modèle. Les items Copernicus peuvent exposer les actifs sous forme de chemins `s3://eodata/Sentinel-2/...` plutôt que d’URL HTTPS : le pipeline conserve ce chemin natif et le valide strictement (schéma S3, bucket `eodata`, préfixe Sentinel-2). Les URL HTTPS d’actifs ne sont acceptées que sur le domaine Copernicus officiel. La découverte STAC n’effectue pas encore le téléchargement. Le navigateur ne reçoit jamais d’URL de source et ne contacte aucun fournisseur externe pour afficher la carte. La redistribution doit inclure la mention « Contains modified Copernicus Sentinel data [année] ».

## Accès aux actifs Copernicus

La recherche STAC et le téléchargement des produits sont deux opérations distinctes. La recherche de métadonnées peut être publique ; le téléchargement de produits via OData exige un jeton OAuth2. L'accès S3 exige des clés S3 générées dans le compte Copernicus. Ces identifiants ne sont ni ceux de Cloudflare ni ceux de GitHub.

Deux voies officielles sont documentées :

- **OData** : authentification auprès du service d'identité Copernicus, puis téléchargement du produit par son identifiant avec un jeton Bearer. Cette voie est adaptée à la récupération d'un produit complet ou d'un fichier ciblé dans le produit.
- **S3 compatible** : clés d'accès générées par le compte Copernicus et endpoint `https://eodata.dataspace.copernicus.eu`. Cette voie est à évaluer en priorité pour les lectures géospatiales par fenêtres, à condition de confirmer les chemins Sentinel-2, les permissions et le support des requêtes partielles sur les actifs concernés.

Aucun compte Copernicus n'est créé automatiquement. Avant l'activation d'une acquisition planifiée, il faudra disposer d'un compte autorisé et injecter les secrets via GitHub Actions Secrets (jamais dans le dépôt, les artefacts, les manifests ou les logs). Les secrets devront être limités au job d'acquisition et ne seront jamais exposés au Worker ni au navigateur. Les noms définitifs des secrets seront fixés après le choix et le test de la méthode d'accès.

Le pipeline doit refuser proprement une réponse 401/403, ne jamais basculer silencieusement vers une source commerciale, et ne jamais marquer une scène comme téléchargée tant que les octets et leur intégrité n'ont pas été vérifiés.

## Format de publication

La sortie retenue est un ensemble de tuiles raster XYZ WebP dans le bucket R2 `upk-tiles` :

`satellite/<revision>/<z>/<x>/<y>.webp`

Ce format est volontairement cohérent avec l’allowlist et le service R2 déjà présents dans UPK. Il évite d’introduire un nouveau protocole PMTiles raster ou une dépendance à une version particulière de GDAL. Le Worker sert les objets existants ; il ne calcule pas de raster à la demande.

- Les révisions sont immuables et identifiées par date/empreinte.
- Le manifeste de la révision contient les scènes, dates d’observation, licences, qualité, couverture et empreintes.
- Un pointeur `satellite/current.json` ne désigne que la dernière révision entièrement validée.
- Une publication se fait en deux phases : téléverser toutes les tuiles et le manifeste, vérifier leur présence/intégrité, puis seulement déplacer le pointeur courant.
- En cas d’échec, le pointeur courant reste inchangé. Les anciennes révisions ne sont jamais écrasées.
- Les tuiles transparentes ou vides ne sont pas publiées.

## Acquisition et composition

1. Charger `niger-boundary.geojson` et vérifier ses métadonnées et son intégrité.
2. Interroger le STAC officiel Copernicus Data Space (`https://stac.dataspace.copernicus.eu/v1/search`) sur l’emprise du Niger, avec le polygone comme filtre spatial exact.
3. Filtrer la collection Sentinel-2 L2A Collection 1, les scènes récentes et les actifs COG nécessaires : B02, B03, B04 et SCL.
4. Vérifier d’abord le schéma réel de chaque actif (URL HTTPS ou stockage S3, type média, projection, blocs et plages). Les téléchargements S3 Copernicus peuvent nécessiter un compte et des identifiants ; aucune hypothèse d’accès anonyme ni de compatibilité COG ne doit être faite avant un test réel. Le traitement doit lire par fenêtres/plages lorsque le format et l’accès le permettent, sans charger une scène entière.
5. Utiliser SCL pour exclure nuages, cirrus, ombres de nuages, neige/glace et pixels invalides. Le pourcentage nuageux déclaré par scène sert uniquement au préfiltrage. La licence et l’attribution de la collection doivent rester attachées au manifeste ; les données Sentinel sont libres d’accès et de réutilisation sous réserve de l’avis légal Copernicus.
6. Composer la couleur naturelle à partir des bandes visibles, en privilégiant le pixel valide le plus récent. Les pixels masqués conservent l’observation claire précédente.
7. Appliquer le polygone administratif exact du Niger avant toute génération de tuile. L’emprise rectangulaire n’est qu’un accélérateur de recherche, jamais un masque.
8. Reprojeter en EPSG:3857 et générer les tuiles XYZ WebP pour les niveaux de zoom explicitement configurés.
9. Vérifier dimensions, projection, transparence hors frontière, couverture utile, proportion de pixels valides, dates des observations et absence d’artefacts avant publication.

## Actualisation et qualité

La fréquence d’exécution du contrôle du catalogue ne constitue pas une promesse de nouvelle image : la revisite nominale de Sentinel-2 est d’environ cinq jours, mais les nuages, ombres, disponibilité des scènes et contrôles qualité peuvent retarder une mise à jour.

Une nouvelle composition n’est publiée que si elle passe les seuils qualité configurés et n’abaisse pas la qualité des pixels déjà couverts. Les secteurs nuageux ou sans nouvelle observation conservent la dernière observation claire. Si une révision n’apporte aucune amélioration acceptable, elle n’est pas promue.

Les seuils, dates, identifiants de scènes, versions des outils et licences doivent être conservés dans le manifeste. La date de traitement ne doit jamais être présentée comme la date de prise de vue.

## Sécurité et coûts

- Aucun secret d’écriture R2 n’est exposé dans le code, les journaux ou le navigateur.
- Le jeton Cloudflare de GitHub Actions est limité aux opérations R2 nécessaires.
- Les clés sont validées par l’allowlist Worker existante ; les niveaux de zoom et coordonnées sont bornés.
- Les traitements sont idempotents et limités en mémoire et en concurrence.
- Le pipeline ne crée pas de bucket, de Worker, de compte tiers ni d’abonnement payant.
- La consommation R2 est surveillée avant d’augmenter la résolution ou les niveaux de zoom.

## Ordre d’implémentation

1. Valider le polygone officiel et ses tests (fait).
2. Découvrir les scènes Sentinel-2 L2A via le STAC Copernicus et tester la sélection des actifs (fait pour les réponses simulées ; la recherche réelle et l’accès aux actifs restent à valider).
3. Implémenter la composition masquée SCL et la conservation des pixels clairs.
4. Générer les tuiles WebP XYZ et tester le masque exact sur les bords du Niger.
5. Ajouter les contrôles qualité et le manifeste versionné.
6. Ajouter le téléversement R2 et la promotion atomique du pointeur courant.
7. Exécuter une première production contrôlée et inspecter visuellement la couverture.
8. Seulement après publication et vérification d’images réelles, activer les modes Satellite et Hybride dans MapLibre.

Aucun mode Satellite ou Hybride ne doit être affiché avant l’étape 8.


## État du moteur de composition (15 décembre 2026)

`infra/satellite/compose_aligned.py` fournit maintenant une première étape exécutable et testée de composition raster :

- Entrée : manifeste local de scènes préparées avec chemins des bandes `red`, `green`, `blue` et `scl`.
- Précondition stricte : toutes les bandes d'une scène, et toutes les scènes combinées, doivent partager exactement le même CRS, la même transformation et les mêmes dimensions. La préparation/reprojection des actifs Copernicus vers cette grille commune reste à construire.
- Le masque utilise les classes SCL invalides 0, 1, 3, 8, 9, 10 et 11.
- Le polygone ADM0 officiel du Niger est transformé dans le CRS du raster puis appliqué pixel par pixel ; aucun rectangle de bbox ne sert de masque.
- Les observations sont parcourues de la plus ancienne à la plus récente : un pixel nuageux n'efface jamais une observation claire précédente.
- Sortie : GeoTIFF RGBA avec transparence hors zone valide et rapport de provenance/qualité.

Les tests synthétiques vérifient la conservation des pixels clairs face à une scène plus récente nuageuse, le remplacement par une observation claire plus récente et le rejet de grilles désalignées. Le CI installe les dépendances raster minimales et exécute ces tests.

**Limite explicite :** ce composant n'acquiert pas les fichiers Copernicus, ne mosaïque pas encore les différentes zones UTM du Niger, ne génère pas les tuiles XYZ/WebP et ne publie rien dans R2. Il s'agit d'un moteur de composition sur grilles déjà harmonisées, pas encore d'une chaîne satellite complète. Aucun secret, téléchargement réel ou changement de production n'a été effectué.
