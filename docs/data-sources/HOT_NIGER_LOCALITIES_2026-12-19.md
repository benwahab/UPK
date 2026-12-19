# HOT Niger — localités et lieux habités (19 décembre 2026)

## Résultat de l'intégration en production

Source : HOT Niger `populated_places`, snapshot OSM du 1er décembre 2026, archive acquise le 17 décembre 2026.

- Archive : `hotosm_ner_populated_places_osm_geojson.zip`
- SHA-256 : `c583a3aad74e2330aeb2512899266d943acfd5b919d50415d247641217b4b1a5`
- Licence : Open Database License (ODbL-1.0)
- Attribution : © OpenStreetMap contributors
- 110 210 objets source lus ; 20 572 possèdent un nom.

### Sélection et contrôles

| Contrôle | Nombre |
|---|---:|
| Objets source | 110 210 |
| Localités nommées avec un type OSM reconnu | 20 305 |
| **Localités insérées en production** | **20 274** |
| Objets sans nom | 89 637 |
| Objets nommés sans type `place=*` reconnu | 268 |
| Objets sans codes administratifs HOT complets | 21 |
| Doublons spatiaux probables retenus pour arbitrage | 10 (5 paires) |

Les doublons retenus sont les deux côtés de cinq paires de noms identiques à moins de 12 mètres ; aucun des deux côtés n'a été choisi arbitrairement. Les 268 objets nommés sans type `place=*` reconnu sont conservés hors de la couche des localités : cette classe contient aussi des bâtiments, installations et polygones résidentiels qui ne doivent pas devenir automatiquement des villages.

Les 20 274 fiches publiées comprennent :

| Type | Nombre |
|---|---:|
| Villages | 13 977 |
| Hameaux | 6 102 |
| Villes (city + town) | 186 |
| Quartiers (suburb) | 2 |
| Habitations isolées | 7 |
| **Total** | **20 274** |

20 261 entités ont une géométrie ponctuelle et 13 ont une géométrie polygonale ; pour ces dernières, un point représentatif est stocké pour la recherche géographique.

### Structure de données

Les localités sont stockées séparément des commerces et services :

- `localites_administratives` : 20 274 lignes avec nom, nom normalisé, type, département, commune, coordonnées, population disponible, source, licence et version.
- `localites_osm_details` : 20 274 lignes avec l'identité OSM unique, le type `place`, les P-codes ADM1/ADM2/ADM3, le nom de région et les métadonnées source.
- Migration : `packages/db/migrations/0039_hot_niger_localities.sql`, enregistrée en production comme migration 41.

Les codes administratifs des 20 274 fiches correspondent tous à une limite officielle existante dans `admin_boundaries` : 8 régions, 67 départements et 264 communes couvertes par ce jeu de données.

### Vérifications après écriture

Contrôles effectués en lecture sur la base primaire D1 de production :

- 20 274 localités ; 20 274 codes géographiques uniques.
- 20 274 identités OSM distinctes et 20 274 lignes de détails.
- 0 coordonnées GPS manquantes ou hors plage.
- 0 code ADM1, ADM2 ou ADM3 sans correspondance dans `admin_boundaries`.
- `PRAGMA quick_check` : `ok`.
- La table `places` reste à 19 575 lignes : aucun commerce, service ou établissement n'a été ajouté, modifié ou supprimé par cet import.
- Import enregistré dans `data_import_runs` sous `hot_populated_places_2026_12_01`, statut `published`.

### Périmètre fonctionnel

Cette opération ajoute la couche géographique et ses index. Elle ne transforme pas les villages en fiches de commerces et ne les mélange pas à `places`. Le raccordement de cette couche au résolveur de localités, à l'autocomplétion et aux filtres de recherche de Ben est une étape applicative distincte ; elle n'est pas déclarée terminée ici.

## Reproductibilité

- Script de préparation : `infra/scripts/prepare-hot-populated-places.py`
- Workflow : `.github/workflows/prepare-hot-populated-places.yml`
- Données préparées : `seed/hot-localities-ne-2026-12-01/part-001.json` à `part-021.json`
- Préparation validée par GitHub Actions : [run 50520510493](https://github.com/benwahab/UPK/actions/runs/50520510493)
- CI du code de préparation et de la migration : [run 50520510531](https://github.com/benwahab/UPK/actions/runs/50520510531)

L'import de production a été effectué via l'accès Cloudflare autorisé, par lots idempotents de 250 enregistrements, puis contrôlé par lecture après écriture. Aucun déploiement du Worker applicatif n'a été effectué pour cette opération.
