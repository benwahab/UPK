# HOT Niger — publication des lieux complémentaires (19 décembre 2026)

## Résultat de production

Source : archives HOT Niger datées du 1er décembre 2026, acquises le 17 décembre 2026. Licence : ODbL 1.0, attribution © OpenStreetMap contributors.

Les candidats HOT Santé et Éducation qui étaient absents de l'inventaire UPK ont été contrôlés par identité OSM, coordonnées, catégorie et rapprochement spatial avant insertion.

| Couche | Candidats non appariés à l'inventaire | Nouveaux lieux publiés | Conservés en attente / non importés |
|---|---:|---:|---:|
| Santé | 109 | 76 | 33 |
| Éducation | 690 | 5 | 685 |
| **Total** | **799** | **81** | **718** |

Les 81 nouvelles fiches sont actives et publiées (`statut_publication=valide`) avec `statut_verification=a_verifier`. Elles sont donc visibles, tout en restant signalées pour vérification terrain. Chaque fiche possède son identité OSM, ses coordonnées, sa catégorie, ses tags disponibles, son URL OSM, sa licence et une ligne de provenance HOT dans `place_sources`.

### Détail des 81 fiches

- Santé : 76 — 70 Santé, 3 Laboratoires d'analyses, 2 Maternités, 1 Centre de santé intégré.
- Éducation : 5 — 4 Écoles et 1 Centre de formation.

### Pourquoi 718 objets n'ont pas été publiés comme établissements

- Santé : 27 objets sans nom et 6 cas ambigus (deux géométries co-localisées pour une même case de santé, deux fiches « Cité Fayçal » à identité incertaine, un jardin d'enfants avec un tag infirmier contradictoire, un laboratoire qui semble être une unité interne d'hôpital).
- Éducation : 619 polygones scolaires sans nom, 62 bâtiments nommés qui semblent être des bâtiments de campus/université plutôt que des établissements autonomes, trois cas ambigus (Salle Chinoise et deux polygones « Escola Mista » proches), et un lycée dont le nom se trouve déjà à proximité d'une fiche UPK existante.

Ces objets ne sont pas supprimés : ils restent dans le dossier source et pourront être réexaminés. Les transformer automatiquement en établissements indépendants aurait créé des doublons ou des fiches trompeuses.

## Autres couches HOT

- Services financiers : déjà traités dans D1 avant cette opération — 439 objets lus, 2 insérés, 436 rapprochés, 1 conservé en attente. Les deux agents nommés « Kiosque Airtel » et « Falla-Phone » sont déjà présents et publiés ; le troisième objet est sans nom.
- Lieux habités (`populated_places`) : 110 210 objets dans l'archive, dont 20 560 avec un nom. Après filtrage sur les véritables valeurs `place=*`, les codes administratifs HOT valides, les coordonnées au Niger et les doublons spatiaux ambigus, **20 274 localités** ont été retenues. Elles sont enregistrées dans `localites_administratives` et `localites_osm_details`, jamais dans `places` : villages, hameaux, villes et autres lieux habités restent séparés des commerces/services et des limites administratives. Les 286 objets nommés restants ne sont pas promus automatiquement ; les critères d'exclusion détaillés sont conservés dans le rapport de préparation du snapshot.

## Contrôle après écriture

Contrôles effectués directement sur la base D1 de production :

- `places` : 19 575 lignes.
- Lieux actifs et publiés : 19 575.
- Lieux sans coordonnées : 0 ; coordonnées hors plage : 0.
- `places_fts` : 19 575 lignes, soit le même nombre que `places`.
- Nouvelles fiches HOT Santé/Éducation : 81 ; provenance HOT : 81 lignes distinctes.
- `PRAGMA quick_check` : `ok`.
- Localités HOT : 20 274 lignes dans `localites_administratives` et 20 274 dans `localites_osm_details` ; 20 274 codes géographiques et identités OSM uniques ; aucune fiche sans nom ni GPS ; aucune coordonnée hors de l'emprise du Niger.
- Rattachement administratif : 0 code commune, département ou région sans correspondance COD-AB ; 0 incohérence de préfixe entre ADM1/ADM2/ADM3 ; 0 fiche locale orpheline de sa ligne OSM.
- Répartition : 13 977 villages, 6 102 hameaux, 186 villes, 7 habitations isolées et 2 quartiers. Les noms identiques restent possibles pour des localités différentes ; 17 941 noms normalisés distincts.
- Aucune localité HOT n'a été ajoutée à `places` (0 ligne `localite_osm_%` dans cette table). La couche est stockée et reliée aux codes ADM1/ADM2/ADM3, mais le routeur de recherche public (`packages/api/src/repositories.ts` et `packages/api/src/router.ts`) ne l'interroge pas encore : ces localités ne sont donc pas encore proposées par la recherche de lieux de l'application. Leur exposition nécessite une route/requête géographique dédiée, sans les mélanger aux résultats de commerces et services.
- Import runs enregistrés : `hot_health_facilities_2026_12_01` et `hot_education_facilities_2026_12_01`, statut `published`.

Aucune fiche déjà existante n'a été modifiée ou supprimée. Les nouvelles insertions ont déclenché les triggers FTS existants.

## Sources et empreintes des archives

- Santé : `6eb6a7acba6cf5f9a220c9c0e0e26cacaf95096b6232fb6bff4a528003c02954`
- Éducation : `52c8bf14090db72643b427ef99dfaa2f1ea0883e129b5890a4c56ed0d4ad0985`
- Services financiers : `adf9787a32ce18b53df2300c61aa0e6328429cac28408b15f91b61ca54fbfce3`
- Lieux habités : `c583a3aad74e2330aeb2512899266d943acfd5b919d50415d247641217b4b1a5`

Le script de préparation du jeu de localités est conservé dans `infra/scripts/prepare-hot-populated-places.py`, et le snapshot contrôlé est versionné dans `seed/hot-localities-ne-2026-12-01/`. Le workflow GitHub temporaire a été retiré, car le jeton d'Actions ne disposait pas du droit d'écriture D1 ; la publication réelle a été effectuée via l'accès Cloudflare autorisé, puis vérifiée par lecture de la base primaire.
