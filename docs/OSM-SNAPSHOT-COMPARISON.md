# Comparaison des snapshots OSM du Niger

Le comparateur `infra/scripts/compare-osm-snapshots.py` compare deux snapshots
normalisés du Niger, indexés par identité OSM (`node|way|relation:id`).

## Exécution

```bash
python infra/scripts/compare-osm-snapshots.py \
  --current seed/osm-niger-2026-11-27/manifest.json \
  --incoming chemin/vers/nouveau-snapshot/manifest.json \
  --out osm-comparison
```

Le workflow manuel **Niger OSM snapshot comparison** permet la même opération
sur GitHub Actions. Les deux snapshots doivent déjà être présents dans le dépôt
et respecter le format du manifeste UPK (`scope: Niger only`, lots déclarés,
comptes exacts).

## Rapports

- `new-records-review.csv`: identités OSM absentes du snapshot courant.
- `changed-records-review.csv`: champs OSM ayant changé pour une identité connue.
- `missing-records-review-only.csv`: identités absentes du snapshot entrant.
  Une absence peut provenir d'une suppression OSM, d'un changement de tags ou
  d'une différence d'extraction ; elle exige une revue humaine et ne désactive
  jamais une fiche UPK.
- `summary.json`: volumes, versions et garde-fous.

## Garde-fous

- Périmètre strictement limité au Niger (code pays NE et contrôle de boîte
  géographique).
- Doublons d'identité OSM et coordonnées invalides : arrêt immédiat.
- Aucun accès à D1, aucun SQL généré, aucune écriture automatique.
- Les fiches manquantes ne sont jamais supprimées ou désactivées.
- Les rapports sont des propositions de revue, pas des décisions de publication.

Le téléchargement et la normalisation du nouvel extrait PBF constituent une
étape séparée : le dépôt ne doit pas importer directement un PBF brut dans D1.
