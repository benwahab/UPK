# Sécurisation du rafraîchissement OSM — Niger

## État du pipeline

Le workflow `.github/workflows/fetch-niger-osm-source.yml` télécharge uniquement
l'extrait public `africa/niger-latest.osm.pbf`, vérifie le MD5 publié par
Geofabrik, calcule un SHA-256 local et conserve l'archive comme artefact
temporaire. Il ne pousse aucun fichier dans le dépôt et n'écrit aucune donnée
dans D1.

Le workflow `.github/workflows/niger-osm-comparison.yml` compare deux snapshots
déjà normalisés. Il ne transforme pas un PBF brut en snapshot UPK.

## Contrôle indispensable avant toute conversion

Le format actuel de UPK est plus riche qu'un simple point OSM. Chaque entrée
peut contenir une catégorie UPK, des identifiants de région/département/commune,
une ville-zone et un quartier. Ces valeurs ne doivent pas être inventées à
partir du seul PBF.

Le référentiel courant est dans
`seed/osm-niger-2026-11-27/manifest.json` et ses dix lots (6 986 lieux).
Le convertisseur devra produire un snapshot candidat distinct, sans remplacer
ce relevé historique.

## Risque identifié dans l'importateur historique

`infra/scripts/import-niger.py` est lié au snapshot fixe
`2026-11-27`. Pour les identifiants déjà présents, son SQL
`ON CONFLICT(id) DO UPDATE` remplace notamment le nom, la catégorie, les
coordonnées, l'adresse, le téléphone, le site web et les horaires.

Ce comportement peut écraser des informations enrichies ou corrigées
manuellement. Il ne faut donc pas utiliser cet importateur pour appliquer
automatiquement un snapshot OSM actualisé.

## Règles du futur convertisseur

1. Lire uniquement l'extrait Niger fourni par Geofabrik.
2. Conserver l'identité OSM stable (`osm_type:osm_id`) et les tags source.
3. Mapper les tags vers les 16 catégories UPK avec une table explicite et testée.
4. Ne rattacher une entrée à une zone administrative que si la correspondance
   est démontrée par les limites officielles disponibles.
5. Conserver les champs inconnus comme inconnus ; ne jamais fabriquer téléphone,
   horaires, adresse ou quartier.
6. Générer un snapshot candidat et un rapport : nouveaux objets, objets
   modifiés, objets absents de la nouvelle source, hors-périmètre et anomalies.
7. Les objets absents restent en revue : aucune suppression automatique.
8. Aucun SQL d'écriture D1, aucun import de production et aucun déploiement dans
   ce pipeline de préparation.

## Attribution

Les données dérivées d'OpenStreetMap doivent conserver la provenance, la
licence ODbL 1.0 et l'attribution « © les contributeurs OpenStreetMap ».


## Convertisseur candidat (sans écriture de production)

Le script `infra/scripts/convert-osm-geojson-to-upk.py` transforme un GeoJSON
exporté depuis le PBF en lots JSON UPK et en rapport de revue. Il ne produit
aucun SQL. Les catégories sont affectées uniquement par une table explicite de
tags OSM ; les objets sans nom explicite ou sans catégorie connue sont écartés
avec un motif dans le rapport.

Les rattachements région/département/commune/ville/quartier restent nuls et
sont marqués `needs_admin_mapping` jusqu'à une correspondance vérifiée. Les
lieux candidats restent `en_attente` et `a_verifier`.

Exécution locale équivalente :

```bash
osmium export niger-latest.osm.pbf -o niger.geojson
python3 infra/scripts/convert-osm-geojson-to-upk.py \
  --input niger.geojson --out ./upk-niger-candidates --snapshot YYYY-MM-DD
python3 -m unittest infra/scripts/test_convert_osm_geojson_to_upk.py
```

Le workflow manuel `.github/workflows/convert-niger-osm-review.yml` réalise
ces étapes et publie un artefact de revue pour 14 jours. Il ne commit pas le
snapshot dans le dépôt et n'écrit jamais dans D1.

La normalisation des noms utilise la décomposition Unicode afin de conserver
les lettres lors de la suppression des accents (par exemple « Hôtel Ténéré »
→ `hotel tenere`). Le rapport détaille aussi les tags OSM non mappés les plus
fréquents, des exemples nommés à examiner et les objets sans nom par catégorie.
`duplicate_osm_objects` compte les occurrences répétées dans le flux source ;
les lots finaux sont dédupliqués par `osm_type:osm_id`.
