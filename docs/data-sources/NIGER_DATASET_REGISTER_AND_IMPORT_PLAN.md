# Registre opérationnel des jeux de données nationaux — Niger

Date de vérification documentaire : 2026-12-17  
Dépôt : benwahab/UPK · branche main  
Référentiel administratif de travail : **8 régions / 63 départements / 266 communes INS**. Le niveau OCHA Admin2 (67 SD0) reste une couche distincte à rapprocher ; il ne remplace pas les 63 départements.

Ce registre complète `NIGER_NATIONAL_DATA_INVENTORY.md`. Il distingue les volumes annoncés par les catalogues des fichiers réellement téléchargés et contrôlés. Les nombres ci-dessous sont des instantanés datés, pas des volumes à additionner.

## 1. Jeux géographiques publics repérés dans Huma Data Bank

Page de catalogue : https://humanitairejobs.org/fr/banque-de-donnees/ner/  
Le catalogue présente des liens de téléchargement, le producteur, le millésime et la licence. Les ressources doivent être téléchargées depuis le producteur d'origine lorsque possible, puis vérifiées par empreinte et contenu.

| Jeu | Volume annoncé | Millésime indiqué | Licence annoncée | Usage UPK |
|---|---:|---|---|---|
| Limites Admin1 | 8 | mise à jour déc. 2026 | CC BY-IGO | comparaison des géométries régionales |
| Limites Admin2 | 67 SD0 | mise à jour déc. 2026 | CC BY-IGO | couche de comparaison, pas nomenclature des 63 départements |
| Limites Admin3 | 266 communes | mise à jour déc. 2026 | CC BY-IGO | contrôle des géométries communales et codes |
| Localités HOT | 19 948 | 2026-12-01 | ODbL | localités, villages, villes, chefs-lieux |
| Santé HOT | 740 à 742 selon l'instantané | 2026-12-01 | ODbL | candidats géographiques sanitaires |
| Éducation HOT | 3 417 à 3 424 selon l'instantané | 2026-12-01 | ODbL | candidats géographiques scolaires |
| Aéroports / pistes HOT | 303 | 2026-12-01 | ODbL | infrastructures aériennes |
| Aéroports OurAirports | 26 dans le catalogue récent ; 25 dans un instantané antérieur | déc. 2026 | domaine public annoncé | comparaison indépendante, ne pas additionner |
| Ports HOT | 9 | 2026-12-01 | ODbL | ports et infrastructures fluviales |
| Banques / ATM / transferts HOT | 439 | 2026-12-01 | ODbL | services financiers |
| Routes principales Natural Earth | 147 objets | v5.1.2 | domaine public | contexte national à petite échelle |
| Fleuves et rivières Natural Earth | 2 objets majeurs | v5.1.2 | domaine public | contexte hydrographique national |

Les variations 740/742, 3 417/3 424, 25/26 et 19 948/19 998 proviennent de pages ou instantanés différents. UPK doit conserver le nombre exact du fichier et son horodatage ; ne jamais choisir un nombre arbitraire ni additionner les versions.

Les jeux de données HOT/OSM recouvrent potentiellement les données Geofabrik déjà traitées dans UPK. Dédupliquer par identifiant source et géométrie ; conserver plusieurs provenances pour un même lieu. Les catégories et schémas ne sont pas identiques entre exports.

## 2. Indicateurs socio-économiques et humanitaires à intégrer comme statistiques, pas comme lieux

Huma Data Bank recense également des indicateurs issus de la Banque mondiale, OMS, UNICEF, FAO, UNESCO, FMI, OIT, HCR, IDMC et autres producteurs. Exemples :
- santé et nutrition : 39 indicateurs ;
- climat et environnement : 5 indicateurs ;
- économie et pauvreté : 20 indicateurs ;
- eau, hygiène et énergie : 9 indicateurs ;
- population : 15 indicateurs ;
- société et numérique : 5 indicateurs ;
- éducation : 14 indicateurs ;
- protection de l'enfance : 2 indicateurs ;
- déplacements : 1 indicateur.

Catalogue : https://humanitairejobs.org/fr/banque-de-donnees/ner/

**Règle d'intégration :** conserver ces observations dans un référentiel statistique avec producteur, indicateur, unité, période, niveau géographique, valeur, statut (estimé/observé), licence et date de publication. Ne jamais créer une fiche de commerce, d'école ou de centre de santé à partir d'une statistique agrégée. La licence doit être vérifiée indicateur par indicateur ; les conditions OMS/UNICEF ne sont pas nécessairement identiques à CC BY 4.0.

Les données de réfugiés, déplacés, sites de protection ou populations vulnérables exigent un examen de confidentialité et de risque. Ne pas importer de coordonnées individuelles ou de sites sensibles dans le répertoire public des lieux.

## 3. Sources géospatiales complémentaires à forte valeur

### GRID3 — population et établissements

- Catalogue : https://data.humdata.org/
- Sources repérées : estimations de population désagrégées par grille pour le Niger (2021), résolution d'environ 100 m, et couches de densité de population.
- Licence annoncée pour les jeux repérés : CC BY 4.0.
- Usage : estimer la population desservie, les bassins de clientèle et les écarts d'accès aux services. Les rasters ne sont pas des points d'établissements et leurs cellules ne doivent pas être converties en commerces.

### Digital Earth Africa

- Portail : https://maps.digitalearth.africa/
- Données d'observation de la Terre, notamment séries Landsat/Sentinel et produits dérivés sur l'eau, l'occupation du sol et l'agriculture.
- Licence annoncée pour les produits repérés : CC BY 4.0 ; confirmer chaque produit.
- Usage : contexte territorial, évolution de l'occupation du sol, observations de l'eau et analyse environnementale. Ce n'est pas une source de fiches d'établissements.

### Natural Earth

- Portail : https://www.naturalearthdata.com/
- Routes principales, grands cours d'eau et éléments cartographiques généralisés ; domaine public annoncé.
- Usage : contexte cartographique national et petites échelles. Ne remplace pas les réseaux routiers détaillés OSM.

### OurAirports

- Portail : https://ourairports.com/data/
- Inventaire indépendant d'aéroports et pistes, domaine public annoncé par le catalogue.
- Usage : comparaison des infrastructures aériennes HOT/OSM. Vérifier activité, type, coordonnées et doublons avant affichage.

### geoBoundaries et UN SALB

- geoBoundaries : https://www.geoboundaries.org/
- UN SALB : https://salb.un.org/fr/node/444
- Utilité : comparaison de géométries administratives et métadonnées.
- Réserve : l'annuaire UN SALB indique qu'aucun jeu géospatial du Niger n'est actuellement publié sur sa page. Ne pas traiter la fiche institutionnelle comme un fichier téléchargeable.
- Toute géométrie alternative reste une couche de comparaison tant que la correspondance avec le référentiel INS n'est pas validée.

## 4. Audit des objets OSM non encore mappés dans le convertisseur UPK

Le rapport du snapshot Geofabrik du 8 décembre 2026 indique :
- 3 582 740 objets GeoJSON lus ;
- 19 112 candidats transformés par les règles de catégories existantes ;
- 5 192 objets OSM dupliqués dans le flux initial ;
- 3 558 334 objets ignorés car leurs tags ne correspondent pas aux règles de catégories actuelles ;
- 102 objets sans identité OSM exploitable.

Les 3,55 millions d'objets ignorés ne sont pas 3,55 millions de lieux publics manquants : la grande majorité correspond à des arbres, zones naturelles, surfaces, végétation, objets de paysage ou géométries non pertinentes pour un annuaire de lieux.

### Familles de tags à examiner pour un enrichissement utile

| Famille OSM non couverte | Exemples constatés dans le rapport | Décision de traitement |
|---|---|---|
| Ressources naturelles et relief | natural=water, wetland, spring, peak, valley, tree | créer une couche géographique environnementale séparée ; ne pas transformer chaque arbre en lieu commercial |
| Sports | leisure=pitch, sport=soccer/basketball/tennis, leisure=track | rattacher aux équipements sportifs/loisirs après vérification de géométrie et doublons |
| Déchets et propreté | amenity=waste_disposal, waste_basket, recycling | couche d'équipements urbains et services de propreté |
| Sécurité et secours | amenity=prison, emergency=fire_hydrant, emergency=official | distinguer équipement public, infrastructure technique et donnée sensible ; revue avant publication |
| Services communautaires | amenity=community_centre, social_facility, shelter | services sociaux/communautaires ; exclure les sites sensibles ou d'hébergement vulnérable |
| Services professionnels | office=notary, insurance, travel_agent, logistics, it | catégories professionnelles si elles correspondent à la taxonomie UPK et sont réellement des lieux accessibles au public |
| Artisanat | craft=tailor, carpenter, metal_construction, dressmaker | sous-catégories d'artisans, sous réserve de correspondance avec la taxonomie |
| Tourisme et culture | tourism=artwork, amenity=theatre, arts_centre, museum | lieux culturels et touristiques ; conserver le tag original |
| Mobilité et rail | railway=rail, level_crossing, crossing | réseau linéaire et points de mobilité séparés des fiches d'établissement |
| Eau potable | natural=spring, amenity=drinking_water, emergency=fire_hydrant | distinguer source naturelle, point d'eau public et équipement incendie |

Le rapport mentionne aussi des valeurs OSM atypiques ou invalides (par exemple `historic=no`, `emergency=no`, `amenity=blackboard`). Elles doivent rester exclues jusqu'à interprétation explicite.

### Garde-fous pour l'extension du convertisseur

- Ne pas mapper un tag inconnu par simple ressemblance textuelle.
- Ne pas convertir les objets naturels, routes, rivières ou zones en établissements professionnels.
- Ne pas attribuer automatiquement une adresse ou une commune sans intersection spatiale contrôlée.
- Les objets sans nom peuvent être conservés uniquement dans une couche d'infrastructure/environnement appropriée ; ne pas les publier comme commerce nommé.
- Garder les géométries d'origine pour les routes, surfaces, hydrographie et limites ; le centroïde est un point de représentation, pas la géométrie source.
- Tester chaque nouvelle règle sur des échantillons nommés et non nommés, points/lignes/polygones, puis faire valider les résultats avant tout import D1.

## 5. Priorité d'acquisition et d'intégration

### Lot A — données publiques téléchargeables, forte valeur

1. HOT localités (instantané exact à enregistrer).
2. HOT écoles et santé.
3. HOT banques, ATM et transferts.
4. HOT aéroports, pistes et ports.
5. OCHA Admin1/Admin3 et Admin2 comme couches séparées de comparaison.
6. OurAirports et Natural Earth pour contrôle indépendant.

Ces jeux ont des volumes, formats et licences affichés dans le catalogue. Leur disponibilité documentaire ne prouve pas que les fichiers ont été téléchargés dans le dépôt.

### Lot B — statistiques officielles et population

1. INS : population et statistiques par région/département/commune.
2. Ministère de l'Éducation : recensement scolaire et indicateurs d'infrastructures.
3. Ministère de la Santé : annuaires et statistiques sanitaires.
4. GRID3 : population griddée et densité.
5. Huma Data Bank : indicateurs sectoriels, après contrôle de la licence de chaque indicateur.

Les statistiques doivent être reliées à un code géographique documenté et conserver leur année de référence.

### Lot C — accès ou licence à confirmer

1. GigaMaps API : accès par clé, conditions de réutilisation à vérifier.
2. ORASTEC/UEMOA : télécharger la couche et résoudre la licence exacte de la ressource.
3. DHIS2/SNIS : obtenir un export autorisé.
4. IRH/SIGNER : trouver l'export hydraulique officiel, récent et documenté.
5. SIMA : obtenir les autorisations nécessaires pour l'extraction en masse et l'usage commercial.
6. Géoportail AMV : clarifier les droits de réutilisation des fichiers de Niamey.

## 6. État technique vérifié dans le dépôt au 17 décembre 2026

- Le convertisseur OSM est un outil de préparation de candidats ; son en-tête précise qu'il ne produit pas de SQL, ne contacte pas D1 et ne modifie pas les seeds.
- Le manifeste OSM du 8 décembre déclare 19 112 candidats.
- Le rapport associé indique `automatic_d1_writes: 0`, `automatic_deletions: 0` et `manual_review_required: true`.
- Les 19 112 candidats ont un rattachement administratif en attente ; aucun identifiant communal ne doit être inventé.
- Le script d'import de production existe dans le dépôt, mais son existence ne prouve pas qu'il a été exécuté pour ce snapshot.
- Les données HOT, GigaMaps, ORASTEC, GRID3, OurAirports, Natural Earth, IRH/SIGNER et SIMA ne sont pas attestées comme intégralement téléchargées, vérifiées ou importées dans D1 par cette revue.
- Aucun nouvel import D1 ni déploiement n'est effectué par ce registre documentaire.

## 7. Critères de clôture d'un lot d'import

Un lot ne sera déclaré « intégré » qu'après :
1. fichier source réellement téléchargé ;
2. producteur, licence, version, date, URL et SHA-256 enregistrés ;
3. contrôle du schéma, CRS, emprise et géométries ;
4. dédoublonnage et mesure des recouvrements ;
5. rattachement communal documenté ou statut « non rattaché » ;
6. tests d'import idempotent et non-destructif ;
7. vérification des nombres avant/après dans une base de test ou un environnement explicitement autorisé ;
8. rapport des rejets et objets en attente ;
9. respect de la distinction entre candidats importés et lieux UPK vérifiés.

Aucune donnée sensible de sécurité, de protection, de refuge ou de population vulnérable ne doit être publiée dans le répertoire public des lieux sans examen spécifique de risque.


## 8. Voie d'acquisition HOT vérifiée — catalogue STAC

Documentation officielle HOT consultée le 17 décembre 2026 :
- Guide HOT Data Exports : https://hotosm.github.io/hot-data-exports/
- Catalogue STAC racine : https://production-raw-data-api.s3.amazonaws.com/ISO3/catalog.json
- Catalogue pays Niger (ISO3 NER) : https://production-raw-data-api.s3.amazonaws.com/ISO3/NER/catalog.json
- Documentation des couches et colonnes : https://hotosm.github.io/hot-data-exports/reference/contents/
- Recherche des jeux sur HDX : https://data.humdata.org/

La documentation HOT confirme que les couches OSM nationales (bâtiments, routes, hydrographie, santé, éducation et autres) sont publiées sur HDX et dans un catalogue STAC. La plupart des pays sont reconstruits mensuellement. Le catalogue STAC est destiné à l'indexation automatisée et aux outils SIG ; HOT documente également l'usage de DuckDB pour interroger les données et découper une zone sans télécharger systématiquement tout le pays.

### Procédure technique à appliquer au Niger

1. Interroger le catalogue pays NER et parcourir les collections/items réellement publiés ; ne pas supposer qu'une couche existe parce qu'elle figure dans la documentation générale.
2. Pour chaque item, relever son identifiant, sa date/période, sa collection, ses assets, son format, sa taille, l'URL de l'asset et toute métadonnée de licence/provenance.
3. Télécharger les assets utiles dans un espace de préparation hors D1 ; conserver l'URL d'origine, l'horodatage, le SHA-256 et la réponse STAC brute.
4. Vérifier le CRS, l'emprise, les colonnes, les géométries invalides, les coordonnées hors Niger et les doublons.
5. Comparer les identifiants OSM et les géométries aux candidats déjà présents dans UPK ; ne pas importer à nouveau les objets déjà représentés.
6. Produire un rapport par couche (source, version, nombre brut, nombre valide, doublons internes, recouvrements UPK, rejets, candidats nouveaux).
7. N'autoriser une intégration D1 qu'après revue du rapport et autorisation distincte d'écriture en production.

**Limite de vérification à cette date :** l'existence du catalogue STAC mondial et du chemin pays NER est documentée, mais le contenu détaillé du catalogue NER et les fichiers binaires correspondants n'ont pas encore été téléchargés ni contrôlés dans cette session. En conséquence, aucun volume de couche HOT n'est déclaré acquis ici. Les volumes du tableau de la section 1 restent des volumes annoncés par le catalogue Huma, pas des imports UPK.

### Règles de licence et de provenance

HOT indique que ses exports sont issus d'OpenStreetMap et relèvent de l'ODbL 1.0 ; l'attribution aux contributeurs OpenStreetMap doit être conservée. Les obligations de partage à l'identique applicables à une base dérivée doivent être examinées avant toute redistribution. La présence d'un asset dans STAC ne dispense pas de vérifier les métadonnées de l'item et la licence du jeu concerné.
