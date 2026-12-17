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

## État réel au 17 décembre 2026

- La documentation HOT et la fiche catalogue Niger ont été consultées.
- Le catalogue STAC Niger et les fichiers bruts des couches n'ont pas encore été téléchargés et vérifiés dans le cadre de cette étape.
- Le workflow `.github/workflows/discover-hot-ner-stac.yml` est manuel et n'a pas été exécuté ici.
- Aucun nouvel objet HOT n'est déclaré importé dans le dépôt ou dans D1 par cette étape.
- Aucune écriture D1, migration, modification des règles métier ou mise en production n'est autorisée par ce document.

## Prochaine étape technique

Obtenir les métadonnées STAC et les fichiers HOT Niger, puis construire un audit de rapprochement en lecture seule sur les couches localités, santé, éducation et services financiers en priorité. Les autres couches seront inventoriées et traitées selon leur pertinence pour le catalogue UPK. L'import éventuel devra faire l'objet d'une validation distincte après examen des rapports et des licences.
