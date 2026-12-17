# Audit d'acquisition et de rapprochement HOT — Niger

Date : 2026-12-17  
Dépôt : benwahab/UPK · branche `main`

## Objectif

Préparer l'exploitation des exports HOT Niger comme couches spécialisées et sources de rapprochement, sans créer de doublons dans le catalogue UPK et sans écriture automatique en production.

## Ce qui est confirmé

HOT publie des couches nationales dérivées d'OpenStreetMap, indexées sur HDX et dans un catalogue STAC. Les formats et couches varient selon le thème ; les exports sont généralement reconstruits chaque mois. La documentation HOT décrit notamment bâtiments, routes, cours d'eau, chemins de fer, établissements de santé et d'éducation, localités, services financiers, aéroports, ports, points d'intérêt et lieux culturels.

Documentation : https://hotosm.github.io/hot-data-exports/

La fiche Niger consultée le 17 décembre 2026 présente, pour l'instantané du 1er décembre 2026, les volumes suivants :

| Couche / jeu | Volume catalogue | Licence annoncée | Usage envisagé |
|---|---:|---|---|
| Localités / populated places | 19 948 | ODbL | rapprochement des localités et rattachements |
| Établissements de santé | 740 | ODbL | rapprochement santé |
| Écoles et établissements d'enseignement | 3 417 | ODbL | rapprochement éducation |
| Aéroports et pistes OSM | 303 | ODbL | infrastructures aériennes |
| Ports | 10 | ODbL | infrastructures portuaires |
| Banques, ATM et transferts | 439 | ODbL | services financiers |

Source catalogue : https://humanitairejobs.org/en/data-bank/ner/  
Les nombres sont des valeurs affichées par le catalogue pour une version donnée, pas des comptages refaits par UPK. Une autre capture de la même page peut afficher 742 structures de santé, 3 424 écoles ou 9 ports. Ne jamais fusionner ces volumes entre instantanés.

## Recouvrement avec les données déjà présentes dans UPK

Le dépôt contient déjà :
- `seed/osm-niger-2026-11-27/` : snapshot historique de 6 986 enregistrements ;
- `upk-niger-candidates/` : snapshot Geofabrik du 8 décembre 2026, 19 112 candidats, répartis en lots ;
- `infra/scripts/convert-osm-geojson-to-upk.py` : convertisseur de revue ;
- `infra/scripts/import-niger-osm-production.py` : importateur de production existant ;
- les tables de provenance `place_sources` et `data_import_runs`.

Les exports HOT étant issus d'OSM, ils peuvent contenir les mêmes objets que Geofabrik. Le rapprochement automatique autorisé à ce stade utilise exclusivement l'identifiant OSM stable (type + identifiant). Les coordonnées et attributs normalisés peuvent servir à constituer une file de rapprochement spatial pour revue humaine, mais jamais à apparier automatiquement. Le nom seul n'est jamais une clé suffisante.

Un objet déjà présent doit conserver sa fiche et ses éventuelles corrections/enrichissements. Une nouvelle source peut être ajoutée comme provenance supplémentaire si le modèle le permet ; elle ne doit pas créer une deuxième fiche automatiquement.

## Taxonomie : ne pas confondre couche HOT et catégorie UPK

Les couches HOT sont des regroupements thématiques d'objets OSM. Elles ne constituent pas automatiquement de nouvelles catégories métier UPK. Avant toute intégration :
1. inspecter les champs et tags réellement fournis ;
2. associer chaque type à une catégorie UPK existante seulement si la correspondance est non ambiguë ;
3. conserver les types non couverts dans une liste de revue ;
4. ne pas élargir la taxonomie ni modifier les règles métier sans décision dédiée.

Les bâtiments, routes, cours d'eau, chemins de fer et autres géométries linéaires ou surfaciques ne doivent pas être convertis arbitrairement en fiches d'établissement. Ils relèvent potentiellement de couches géographiques séparées.

## Rattachement administratif

Le code administratif fourni par HOT peut être utile au rapprochement, mais il doit être contrôlé contre le référentiel de travail INS : **8 régions, 63 départements, 266 communes**. Les 67 unités OCHA Admin2 restent une couche distincte et ne remplacent pas les 63 départements.

Aucun identifiant administratif ne doit être inventé. Les correspondances incertaines restent en attente de validation.

## Contrôles requis à réception des fichiers

Pour chaque couche et chaque version :
- conserver l'URL d'origine, le producteur, le nom de fichier, la date de publication, la date de téléchargement, la licence et l'attribution ;
- calculer SHA-256 et enregistrer le nombre réel d'entités ;
- vérifier le CRS et la validité des coordonnées/géométries ;
- vérifier que les points sont dans l'emprise du Niger ;
- mesurer les identifiants OSM absents et les doublons internes ;
- rapprocher par identifiant OSM, puis détecter les rapprochements spatiaux à examiner ;
- comparer les attributs sans écraser les valeurs existantes ;
- produire un rapport : nouveaux objets, déjà connus, enrichissements possibles, conflits, non appariés et anomalies ;
- conserver les objets supprimés ou absents de la nouvelle version en revue, sans suppression automatique.


### Acquisition des quatre couches prioritaires et audit exact OSM

Le workflow d'acquisition et de revue s'est terminé avec succès :

- Exécution : https://github.com/benwahab/UPK/actions/runs/49969211378
- Commit déclencheur : `53f87217f37d6c2cf52b34dc805a8f6cda92cbcf`
- Artefact de revue : `upk-hot-ner-priority-geojson-and-audit`, 20 498 722 octets, identifiant `17077391753`.
- Les quatre archives ZIP ont été téléchargées, testées et extraites ; les empreintes SHA-256 figurent dans `hot-ner-data/acquisition-manifest.json` de l'artefact.
- Les rapports CSV et JSON sont dans `hot-ner-audit/`.

Résultats du rapprochement par identité OSM exacte (type + identifiant), contre le snapshot global des 19 112 candidats UPK :

| Couche HOT | Entités HOT lues | Correspondances exactes UPK | HOT sans correspondance dans les candidats | Identité absente | Doublons internes HOT |
|---|---:|---:|---:|---:|---:|
| Localités | 110 210 | 12 | 110 198 | 0 | 0 |
| Santé | 762 | 653 | 109 | 0 | 0 |
| Éducation | 3 452 | 2 762 | 690 | 0 | 0 |
| Services financiers | 439 | 436 | 3 | 0 | 0 |

**Interprétation prudente :** les 19 112 candidats UPK forment un ensemble transversal à plusieurs catégories. Le compteur « candidats UPK absents de la couche » du rapport par couche n'est donc pas un indicateur de données manquantes dans cette couche. Le README livré dans l'archive `populated_places` indique que l'export OEx applique une union de filtres de catégories OSM ; ses 110 210 entités ne doivent donc pas être assimilées sans contrôle à 110 210 localités habitées. Ce volume dépasse nettement celui affiché dans certaines fiches catalogue : la définition exacte, les types de géométrie, les tags et les noms doivent être qualifiés avant tout usage métier.

Les correspondances exactes ne déclenchent ni fusion ni enrichissement : elles constituent des rapprochements techniques à examiner. Les objets HOT sans correspondance UPK restent des candidats externes, pas des créations automatiques. Aucun rapprochement par nom ou coordonnées n'a été effectué.

**Effets :** aucun changement des fichiers seed existants, aucune écriture D1, aucune migration, aucune suppression, aucune publication et aucune modification des règles métier.

## État réel au 17 décembre 2026

### Découverte STAC exécutée

Le workflow `.github/workflows/discover-hot-ner-stac.yml` a été déclenché automatiquement depuis `main` et s'est terminé avec succès :

- Exécution GitHub Actions : https://github.com/benwahab/UPK/actions/runs/49968678758
- Commit déclencheur : `98cd8eb59282750bfa2a4b5d0688468343b14740`
- Artefact : `upk-hot-ner-stac-metadata` (155 543 octets), identifiant `17077171891` ; conservation annoncée jusqu'au 31 décembre 2026.
- Catalogue interrogé : `https://production-raw-data-api.s3.amazonaws.com/ISO3/NER/catalog.json`
- Date de collecte : `2026-12-17T03:34:07Z`
- Résultat : 12 collections et 12 items STAC, tous annoncés sous licence ODbL-1.0.
- Date des items dans le catalogue : `2026-12-01T00:00:00Z`.

Collections confirmées : airports, buildings, cultural_places, education_facilities, financial_services, health_facilities, points_of_interest, populated_places, railways, roads, sea_ports et waterways.

Les métadonnées exposent notamment des fichiers GeoJSON ZIP pour les couches ponctuelles, des GeoPackage/GeoParquet et PMTiles selon la couche. Les couches bâtiments et routes n'exposent pas d'asset GeoJSON dans cet instantané. Les tailles déclarées dans STAC sont des métadonnées fournisseur et ne remplacent pas une vérification du fichier téléchargé.

**Périmètre de cette exécution : métadonnées uniquement. Aucun asset géographique HOT n'a été téléchargé par ce workflow.** L'artefact STAC a été récupéré pour inspection et contient le catalogue, les 12 fiches de collection, les 12 fiches item et le manifeste.

### État d'intégration

- Aucun nouvel objet HOT n'est déclaré importé dans le dépôt ou dans D1 par cette étape.
- Aucun rapprochement effectif HOT ↔ candidats UPK n'a encore été calculé : seuls les identifiants d'assets et les métadonnées STAC ont été vérifiés.
- Aucune écriture D1, migration, modification des règles métier ou mise en production n'a été effectuée.

## Prochaine étape technique

Télécharger les assets GeoJSON des couches prioritaires localités, santé, éducation et services financiers, vérifier leur intégrité et leur licence, puis construire un audit de rapprochement en lecture seule par identifiant OSM exact. Garder les bâtiments, routes, cours d'eau et chemins de fer dans des couches géographiques distinctes. Les rapprochements par nom ou proximité spatiale restent des suggestions de revue humaine. Toute intégration métier ou import D1 fera l'objet d'une validation distincte après examen des rapports.
