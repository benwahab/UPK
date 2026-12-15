# Pipeline d’imagerie satellite UPK — Niger

## Décisions d’architecture

Le traitement raster est exécuté dans GitHub Actions, sur un runner éphémère séparé du Worker UPK et du conteneur Valhalla. Il n’ajoute aucun service Cloudflare, ne modifie aucun Durable Object et n’exige aucun fournisseur de tuiles commercial.

Le catalogue de référence est le STAC officiel du Copernicus Data Space Ecosystem, collection `sentinel-2-l2a` (Level-2A Collection 1). La découverte des scènes est faite par `discover_scenes.py`, avec le polygone exact du Niger dans le champ STAC `intersects`. Les actifs et leurs URL sont lus dans chaque item STAC ; aucune URL d’actif n’est construite à partir d’un modèle. Les items Copernicus peuvent exposer les actifs sous forme de chemins `s3://eodata/Sentinel-2/...` plutôt que d’URL HTTPS : le pipeline conserve ce chemin natif et le valide strictement (schéma S3, bucket `eodata`, préfixe Sentinel-2). Les URL HTTPS d’actifs ne sont acceptées que sur le domaine Copernicus officiel. La découverte STAC n’effectue pas encore le téléchargement. Le navigateur ne reçoit jamais d’URL de source et ne contacte aucun fournisseur externe pour afficher la carte. La redistribution doit inclure la mention « Contains modified Copernicus Sentinel data [année] ».

## Accès aux actifs Copernicus

La recherche STAC et le téléchargement des produits sont deux opérations distinctes. La recherche de métadonnées peut être publique ; le téléchargement de produits via OData exige un jeton OAuth2. L'accès S3 exige des clés S3 générées dans le compte Copernicus. Ces identifiants ne sont ni ceux de Cloudflare ni ceux de GitHub.

Deux voies officielles sont documentées :

- **OData** : authentification auprès du service d'identité Copernicus, puis téléchargement du produit par son identifiant avec un jeton Bearer. Cette voie est adaptée à la récupération d'un produit complet ou d'un fichier ciblé dans le produit.
- **S3 compatible** : clés d'accès générées par le compte Copernicus et endpoint `https://eodata.dataspace.copernicus.eu`. Cette voie est à évaluer en priorité pour les lectures géospatiales par fenêtres, à condition de confirmer les chemins Sentinel-2, les permissions et le support des requêtes partielles sur les actifs concernés.

Aucun compte Copernicus n'est créé automatiquement. Avant l'activation d'une acquisition planifiée, il faudra disposer d'un compte autorisé et injecter les secrets via GitHub Actions Secrets (jamais dans le dépôt, les artefacts, les manifests ou les logs).

Le workflow manuel `.github/workflows/satellite-access-preflight.yml` permet de tester cette étape sans télécharger de produit complet. Il recherche d'abord une scène STAC réelle, puis `check_copernicus_s3.py` vérifie pour B02, B03, B04 et SCL : accès authentifié, métadonnées de l'objet et lecture partielle HTTP 206 des 16 premiers Kio. Les secrets attendus sont `COPERNICUS_S3_ACCESS_KEY` et `COPERNICUS_S3_SECRET_KEY`, configurés dans les secrets du dépôt GitHub. Le rapport d'artefact ne contient ni identifiant secret ni contenu image. Ce précontrôle valide l'accès et le support des plages, pas encore la compatibilité COG ni la capacité à lire efficacement des fenêtres JP2. Les secrets devront être limités au job d'acquisition et ne seront jamais exposés au Worker ni au navigateur. Les noms définitifs des secrets seront fixés après le choix et le test de la méthode d'accès.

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

**Limite explicite du compositeur aligné :** `compose_aligned.py` n'acquiert pas les fichiers Copernicus et exige des bandes déjà alignées sur une grille commune. Il reste utile pour les composites GeoTIFF, mais le nouveau générateur XYZ ci-dessous réalise désormais la reprojection à la volée par tuile.


## Génération XYZ par tuile (15 décembre 2026)

`infra/satellite/build_xyz_tiles.py` ajoute une voie de traitement tile-first pour éviter de matérialiser un raster national géant en mémoire :

- Entrée : manifeste de scènes fournissant des chemins GeoTIFF lisibles par GDAL ; chemins locaux et COG publics distants `/vsis3/` sont pris en charge.
- Chaque bande est reprojetée directement vers la grille 256 × 256 de la tuile cible EPSG:3857 ; les bandes RGB utilisent le rééchantillonnage bilinéaire et SCL le plus proche voisin.
- Chaque bande accepte un chemin unique ou une liste ordonnée de granules. Les granules d'une même scène peuvent provenir de zones UTM différentes : ils sont reprojetés individuellement vers la même tuile Web Mercator, sans exiger un CRS source commun. RGB et SCL doivent fournir le même nombre de granules et suivre le même ordre. Les emprises des granules sont pré-calculées en EPSG:3857 afin d'éviter les lectures/reprojections qui ne croisent pas la tuile cible.
- Le polygone ADM0 officiel du Niger est transformé en EPSG:3857 et rasterisé dans chaque tuile. La bbox ne sert qu'à calculer les tuiles candidates ; les pixels hors polygone restent transparents.
- Les scènes sont traitées de la plus ancienne à la plus récente. Une observation claire récente remplace l'ancienne ; une observation masquée par SCL ne supprime pas la couverture claire antérieure.
- Seules les tuiles contenant des pixels clairs à l'intérieur du Niger sont écrites, en WebP RGBA, sous `satellite/<revision>/<z>/<x>/<y>.webp`.
- Les zooms par défaut sont 6 à 10 (plafond technique 14) et un garde-fou limite le nombre de tuiles candidates. La plage doit être calibrée avant une exécution nationale haute résolution.

Les tests synthétiques couvrent l'encodage WebP RGBA, la transparence hors frontière, la conservation de couverture face à une scène plus récente nuageuse, les entrées multi-granules et le plafond de calcul. Le CI installe Pillow et exécute ces tests.

**Limites restantes :** le script ne télécharge pas les actifs Copernicus, ne s'authentifie pas auprès du stockage S3, n'effectue pas de publication R2 et ne promeut aucun pointeur `current.json`. Il ne constitue donc pas encore une imagerie satellite réelle disponible dans UPK. Les fichiers locaux doivent être acquis et vérifiés séparément ; aucune donnée synthétique n'est présentée comme image réelle.


## Source publique sans identifiants Copernicus

Une voie alternative est préparée avec le catalogue Earth Search d'Element 84 et les buckets Sentinel-2 inscrits au registre AWS Open Data. Ces ressources sont publiquement accessibles sans compte AWS ; cela ne crée ni abonnement ni service payant UPK. La source reste une archive publique externe, tandis que les images destinées aux utilisateurs seront copiées, traitées et servies depuis le R2 UPK.

- Catalogue : `https://earth-search.aws.element84.com/v1/search`, collection `sentinel-2-c1-l2a`.
- Buckets autorisés : `sentinel-cogs`, `e84-earth-search-sentinel-data` et `sentinel-s2-l2a`, avec leurs régions explicitement définies.
- `discover_public_scenes.py` envoie le polygone officiel complet du Niger dans `intersects`, et n'accepte que les quatre actifs RGB/SCL des buckets autorisés.
- Le workflow manuel `.github/workflows/public-sentinel-access-preflight.yml` vérifie réellement, sans identifiants, HEAD et lecture HTTP 206 des 16 premiers Kio pour B02/B03/B04/SCL d'une même scène.
- Aucun repli vers un fournisseur commercial n'est prévu. Les URLs/objets source ne seront jamais utilisés directement par le navigateur UPK.

**État :** l'accès anonyme est documenté par le registre AWS Open Data, mais la compatibilité effective des quatre actifs, leurs plages et leurs grilles doit être confirmée par le workflow de précontrôle. Ce test ne télécharge pas une scène complète et ne publie aucune image dans R2. Tant que ce test n'a pas réussi, la voie publique n'est pas considérée comme opérationnelle et les modes Satellite/Hybride restent désactivés.


## Précontrôle raster anonyme — résultat réel

Le workflow `.github/workflows/public-sentinel-access-preflight.yml` a réussi son premier contrôle d'accès objet sur `main` le 15 décembre 2026 (run GitHub Actions `49488988274`, commit `66b6bed708d7aa6a847b87b9187e25ebe8317b8e`). Il a trouvé 70 scènes sur 60 jours et vérifié sans identifiants des lectures HTTP 206 de 16 Kio pour B02/B03/B04/SCL d'une même scène. Les quatre objets étaient dans le bucket public `e84-earth-search-sentinel-data`; les tailles rapportées étaient environ 53,1 Mo, 54,4 Mo, 55,2 Mo et 158 Ko.

Cette réussite confirme l'accès anonyme aux objets et aux plages, mais ne prouve pas à elle seule que GDAL/Rasterio peut lire les TIFF distants par fenêtres. Le workflow ajoute donc une seconde vérification : ouverture via `/vsis3/` en mode anonyme, lecture d'une petite fenêtre raster pour chaque bande et collecte du CRS, de la grille, du type de données et des blocs. Aucune scène complète n'est téléchargée et aucun contenu image n'est conservé dans l'artefact. La publication R2 reste une étape distincte et désactivée.


## Acquisition distante et smoke test XYZ

Après validation anonyme des COG, `prepare_public_xyz_manifest.py` transforme uniquement la scène explicitement validée par le rapport d'inspection en chemins GDAL `/vsis3/`. Le workflow public exécute ensuite `build_xyz_tiles.py` directement sur les COG publics, en accès anonyme et par fenêtres/plages, pour produire un premier lot de vraies tuiles WebP à zoom 6. Le workflow vérifie les dimensions 256×256, le canal alpha et la présence de pixels opaques, puis conserve les tuiles et rapports comme artefacts GitHub Actions temporaires. Cette étape ne téléverse rien dans R2 et ne change pas la production. Le smoke test d'une seule scène démontre le chemin de bout en bout pour un fragment du Niger ; il ne vaut pas encore couverture nationale.


Le smoke test de génération XYZ est réglé sur le zoom 8 afin de contrôler un rendu plus détaillé qu'au zoom 6 ; il reste limité à une seule scène réelle et ne prétend pas couvrir tout le Niger.


## Couleur naturelle Sentinel-2

Les bandes visibles des COG Sentinel-2 utilisent l'échelle numérique de réflectance DN 0–10000. Les compositeurs XYZ et GeoTIFF utilisent cette échelle avant l'application du gamma d'affichage ; l'échelle est inscrite dans le rapport de génération pour assurer la traçabilité et éviter la saturation prématurée des pixels.


Le générateur XYZ pré-calcule maintenant les emprises des granules en EPSG:3857 et ignore une source qui ne recoupe pas la tuile cible avant toute reprojection. Cette optimisation est nécessaire pour composer plusieurs dizaines de granules/observations Sentinel-2 sur l'ensemble du Niger sans relire chaque scène pour chaque tuile.


## Mosaïque multi-scènes par tuile MGRS

`prepare_public_mosaic_manifest.py` sélectionne les acquisitions les plus récentes par tuile MGRS, en round-robin pour conserver la diversité spatiale si un plafond global est atteint. Le précontrôle public prépare jusqu'à deux scènes par tuile et quarante scènes au total, puis génère un aperçu XYZ au zoom 8. Le générateur évite désormais les reprojections pour les granules dont l'emprise ne croise pas la tuile. Le résultat reste un artefact de validation : aucune publication R2 ni promotion de révision courante.
