# Extension du catalogue UPK — Bénin

**Périmètre :** référentiel administratif et préparation des POI.  
**État :** scripts et schéma préparés sur `main`; import local et production non exécutés.

## 1. Référentiel officiel IGN

Sources prioritaires :

- [Localités et chefs-lieux de village](https://ign.bj/donnees/localites-et-chefs-lieux-de-village) — 5 291 points, code géographique, nom, type/statut administratif, département, commune, arrondissement, coordonnées WGS84.
- [Limites communales](https://ign.bj/donnees/limites-communales) — 77 polygones communaux en WGS84.
- [Limites des arrondissements](https://ign.bj/donnees/limites-des-arrondissements) — 546 polygones avec département et commune en WGS84.
- Les deux jeux indiquent la Licence Ouverte / Open Licence 2.0 (Etalab), avec attribution à l'IGN Bénin.

Les localités administratives sont stockées dans `localites_administratives`, jamais dans `places` comme commerces ou établissements. Les arrondissements sont dédupliqués par département + commune + nom. Les points sont contrôlés dans le polygone officiel de leur commune ; un seul point rejeté bloque le lot.

## 2. Préparer le lot IGN

Depuis la racine du dépôt :

```bash
python3 infra/scripts/import-benin-ign.py --out /tmp/upk-benin-ign
```

Le script télécharge les deux GeoJSON officiels, vérifie le type FeatureCollection, les volumes attendus (5 291 localités et 77 communes), les codes géographiques uniques, les coordonnées WGS84, l'emprise et l'appartenance de chaque point à sa commune. Il produit des fichiers SQL découpés et `quality-report.json`.

Pour utiliser des fichiers déjà téléchargés :

```bash
python3 infra/scripts/import-benin-ign.py \
  --input /chemin/localites.geojson \
  --boundaries /chemin/limites-communales.geojson \
  --out /tmp/upk-benin-ign
```

## 3. Test local seulement

Après vérification du rapport qualité :

```bash
pnpm exec wrangler d1 migrations apply upk --local --config infra/wrangler.toml
for f in /tmp/upk-benin-ign/*.sql; do
  pnpm exec wrangler d1 execute upk --local --config infra/wrangler.toml --file "$f"
done
```

Contrôler ensuite les volumes, les codes uniques, les 77 communes et le rattachement des localités. Ne pas appliquer les fichiers SQL à la base distante tant que les contrôles et tests applicatifs n'ont pas été approuvés.

## 4. Overture Maps — complément POI

La source officielle recommande le client Python `overturemaps`, qui lit le GeoParquet cloud et utilise le catalogue STAC pour cibler la version la plus récente :

```bash
python3 -m pip install overturemaps
overturemaps download \
  --bbox=0.78,6.22,3.83,12.40 \
  --type=place \
  -f geojson \
  -o /tmp/overture-benin-places.geojson
```

La bbox sert uniquement à l'extraction. Elle inclut des zones voisines : **elle ne suffit pas à décider qu'un POI est au Bénin**. Chaque point doit être vérifié contre les limites communales IGN ou une géométrie nationale officielle, puis recoupé avec `addresses[].country = BJ` lorsqu'une adresse est disponible. Les cas sans pays d'adresse restent à contrôler si leur rattachement spatial n'est pas établi.

Le schéma Places v2.0.0 utilise `taxonomy.primary`, `taxonomy.hierarchy` et `basic_category` ; l'ancien champ `categories` a été supprimé. Conserver le GERS ID, la version de publication, la confiance, les sources et leurs identifiants.

### Règles d'acceptation Overture

- Le score `confidence` indique la confiance d'existence, pas l'exactitude de l'adresse, de la catégorie ou l'ouverture actuelle.
- Overture signale des doublons, un taux de données parasites et une complétude parfois faible. Son score de confiance ne résout pas les doublons.
- Aucun enregistrement n'est publié automatiquement. Les fiches candidates restent en attente de vérification.
- Ne pas fusionner uniquement sur le nom ou la proximité. Croiser GERS, nom, catégorie, adresse, téléphone, site web et position avec OSM et les sources locales.
- Les licences sont conservées par fournisseur : CC0 pour AllThePlaces, CDLA Permissive 2.0 pour la plupart des fournisseurs, Apache 2.0 pour Foursquare dans la publication de novembre 2026. Vérifier la page d'attribution Overture à chaque nouvelle version.
- Une jointure avec des données OSM peut entraîner des obligations ODbL pour une base dérivée. Garder les corpus et leurs provenances traçables ; demander une revue de licence avant toute publication d'un jeu fusionné.

## 5. Publication

Le schéma ajoute les tables `arrondissements`, `localites_administratives`, `place_sources` et `data_import_runs`. Le Bénin est rattaché à une racine nationale `Bénin`, puis aux 12 départements et 77 communes ; les 546 arrondissements sont rattachés à leurs communes. Les migrations et les fichiers générés doivent être testés localement. Aucun import distant, changement du Worker Cloudflare ou déploiement ne fait partie de cette préparation.

## Références techniques

- [IGN Bénin — catalogue des données](https://ign.bj/donnees)
- [Overture Places — guide, schéma, confiance et qualité](https://docs.overturemaps.org/guides/places/)
- [Overture — client Python et téléchargement par bbox](https://docs.overturemaps.org/getting-data/overturemaps-py/)
- [Overture — attribution et licences](https://docs.overturemaps.org/attribution/)
