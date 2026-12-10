# Attribution des données géographiques — UPK Niger

## OpenStreetMap — catalogue national

- **Fichier** : `seed/osm-niger-2026-11-27/` (manifeste et lots JSON).
- **Périmètre** : Niger uniquement.
- **Snapshot** : 27 novembre 2026.
- **Volume** : 6 986 lieux, répartis en 10 lots.
- **Licence** : ODbL 1.0 (Open Database License).
- **Attribution obligatoire** : « © les contributeurs OpenStreetMap ».
- **Traçabilité** : chaque lieu conserve notamment `osm_id`, `osm_type`,
  `source_url`, `licence_source`, `importe_le` et `osm_tags`.

## GeoNames — hiérarchie géographique

- **Fichier** : `seed/geonames-niger-2026-11-27.json`.
- **Périmètre** : Niger uniquement.
- **Snapshot** : 27 novembre 2026.
- **Licence** : CC BY 4.0.
- **Attribution** : « Données géographiques : GeoNames (CC BY 4.0) ».

## Limites administratives

Les limites administratives conservées dans UPK concernent le Niger. La
provenance, la version du jeu de données et la licence restent enregistrées
dans les métadonnées de chaque limite.

## Catégories

`seed/categories-2026-11-27.json` contient le référentiel fonctionnel des
catégories UPK. Il s'agit d'un référentiel partagé, non d'un jeu de données
géographiques étranger.

## Snapshot historique de Niamey

- **Fichier** : `seed/niamey-2026-08-30.json`.
- **Zone** : Niamey, Niger.
- **Source** : OpenStreetMap, extrait via Overpass.
- **Volume** : 1 546 lieux.
- **Licence** : ODbL 1.0.
- **Attribution** : « © les contributeurs OpenStreetMap ».

## Obligations ODbL

Toute diffusion publique de données dérivées doit afficher l'attribution
« © les contributeurs OpenStreetMap », conserver la provenance des
enregistrements et respecter les obligations de partage à l'identique
applicables aux bases dérivées.

Les coordonnées, contacts et adresses absents des sources restent absents :
aucune donnée n'est inventée.

## Noms arabes et anglais des zones — GeoNames et Wikidata

- **Fichier** : `seed/geonames-names-ne-2026-12-10.json` (généré par
  `infra/scripts/fetch-geonames-names.py`, migration
  `packages/db/migrations/0031_geo_name_translations.sql`).
- **Sources** : noms alternatifs GeoNames (CC BY 4.0) ; libellés Wikidata (CC0)
  reliés par la propriété P1566 quand GeoNames n'a pas de nom.
- **Garde-fou** : un libellé Wikidata dont la forme anglaise ne ressemble pas au
  nom UPK de la zone est écarté (5 valeurs écartées). Une zone sans nom connu
  garde son nom d'origine.
