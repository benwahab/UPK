# Audit Overture Maps — périmètre Niger

L'audit Overture de UPK est désormais limité au **Niger**. Les deux fichiers
sources à la racine du dépôt ne contiennent que les candidats dont
`code_pays=NE` (156 lignes au moment du nettoyage). Un index source stable
est conservé pour maintenir la correspondance des vérifications manuelles.

## Exécution

```bash
python3 infra/scripts/audit-overture.py
python3 infra/scripts/import-overture.py
```

L'audit lit uniquement :
- les candidats Overture du Niger ;
- le catalogue OSM du Niger, via `seed/osm-niger-2026-11-27/manifest.json`
  et ses lots ;
- la hiérarchie GeoNames du Niger ;
- les vérifications web conservées pour les candidats nigériens.

Le script interrompt l'exécution si un fichier source contient un code pays
autre que `NE`, ou si le manifeste OSM ne correspond pas aux lots attendus.

## Sorties

Les CSV de classement, les SQL d'intégration, le manifeste et le rollback
sont générés localement et publiés comme artefacts du workflow GitHub Actions.
Ils ne sont pas conservés dans le dépôt afin d'éviter de garder des exports
historiques contenant des données d'autres pays.

**Important :** générer les SQL ne les exécute pas. Aucun import ou déploiement
en production n'est déclenché par cet audit. Toute exécution SQL en production
nécessite une validation distincte et une sauvegarde D1.

## Règles de qualité

- Un score Overture ne constitue pas une preuve d'existence.
- Les doublons sont contrôlés par nom, catégorie, coordonnées et contacts.
- Les contacts génériques ne sont pas considérés comme une preuve suffisante.
- Les champs non fournis par une source fiable restent vides.
- Les décisions incertaines restent en revue humaine.
