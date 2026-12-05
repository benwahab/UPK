# Audit Overture UPK — Niger uniquement

Le périmètre de travail d'UPK est limité au Niger. Les anciens rapports
multi-pays et les exports associés ont été retirés du dépôt.

L'audit reproductible utilise uniquement les candidats Overture nigériens,
le catalogue OSM national et la hiérarchie GeoNames du Niger.

- Script de classement : `infra/scripts/audit-overture.py`
- Générateur SQL (sans exécution) : `infra/scripts/import-overture.py`
- Documentation : `docs/overture/README.md`
- Workflow : `Overture audit`

Les résultats complets sont produits dans le workflow GitHub Actions sous
forme d'artefact. Le pipeline vérifie que deux exécutions successives
produisent exactement les mêmes fichiers.

Aucun SQL n'est exécuté sur D1 et aucun déploiement de production n'est
déclenché par cet audit.
