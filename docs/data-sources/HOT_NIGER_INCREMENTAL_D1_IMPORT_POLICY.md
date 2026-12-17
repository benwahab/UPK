# Import D1 incrémental des groupes HOT Niger

Date : 17 décembre 2026  
Dépôt : `benwahab/UPK` · branche `main`  
Périmètre : lieux HOT/OSM candidats du Niger uniquement.

## Décision opérationnelle

À la demande du propriétaire du projet, l'objectif devient **d'intégrer progressivement tous les lieux identifiés et suffisamment documentés**, sans attendre que chaque détail administratif ou institutionnel soit parfait. Les corrections, précisions et confirmations pourront ensuite être apportées par les signalements et le processus normal de modération UPK.

L'importation en base rend immédiatement les fiches publiques (`statut_publication='valide'`) mais non vérifiées (`statut_verification='a_verifier'`). La publication ne vaut jamais validation éditoriale : chaque fiche OSM reste visible dans la file de modération jusqu'à son contrôle. La modération peut corriger ses informations ou la retirer de la publication. Ne jamais attribuer automatiquement `verifie` ou `source_fiable`.

Cette procédure ne change ni les règles métier, ni les seeds, ni la taxonomie, ni les règles de modération/publication.

## Définition d'un groupe intégrable

Un groupe est intégrable lorsque chaque objet possède une identité source exploitable, un nom ou une désignation honnête, une position géographique exploitable et une provenance traçable. Les informations manquantes sont explicitement marquées comme inconnues, jamais inventées. Pour chaque objet, documenter :

1. **Identité source** : fournisseur, instantané/version, licence, attribution, type OSM et identifiant OSM exact.
2. **Identité du lieu** : preuve que l'objet cartographique désigne bien l'établissement autonome attendu (et non un bâtiment annexe, un service interne, une résidence, une partie de campus ou une ancienne emprise).
3. **Preuve d'existence et de statut** : source institutionnelle ou indépendante pertinente, suffisamment récente selon la nature du lieu. Une preuve historique est étiquetée comme telle.
4. **Catégorie** : catégorie UPK existante justifiée par la preuve. Aucun slug ni catégorie ne doit être inventé ou détourné.
5. **Géographie administrative** : région, département et commune rapprochés du référentiel INS ; aucun rattachement n'est déduit du seul code HOT ou d'une approximation.
6. **Déduplication** : contrôle exact `(osm_type, osm_id)`, noms normalisés et alias, puis examen spatial des candidats et des fiches UPK proches. Un nom identique ou une proximité ne constitue jamais une clé de fusion.
7. **Provenance** : URL(s), date(s) de consultation, version de la source, licence et justification de décision conservées.
8. **Décision par objet** : statut explicite `integrable_pending_review`, `held` ou `rejected`, avec motif. Les objets intégrables sont publiés dès l'insertion, mais restent non vérifiés ; les objets dont l'identité source est inexploitable, les coordonnées incohérentes ou les risques de doublon non maîtrisés restent `held`.

Une institution officiellement attestée n'implique pas que l'objet OSM correspondant soit identifié. De même, l'absence d'identité OSM exacte dans D1 n'autorise pas à elle seule l'insertion.

## Contrôles juste avant chaque écriture

Les contrôles sont relancés sur la production immédiatement avant l'import du groupe :

- identité OSM exacte absente ;
- aucune collision de nom ou d'alias non résolue ;
- rapprochement spatial contrôlé ;
- catégorie et rattachement administratif valides ;
- aucune fiche existante enrichie ne sera remplacée ;
- aucun champ métier manuel ne sera écrasé.

Si un conflit nouveau apparaît entre la validation documentaire et l'écriture, l'objet repasse en `held`.

## Règles d'écriture

- N'utiliser que les identités explicitement `integrable_pending_review` dans le manifeste gelé du groupe.
- Écrire uniquement les nouvelles fiches absentes ; ne pas faire d'upsert destructif sur les fiches existantes.
- Conserver les tags OSM originaux, l'identité source, la licence, l'attribution, la date du snapshot et les URL de preuve.
- Créer la provenance `place_sources` de façon idempotente.
- Enregistrer un `data_import_runs` distinct par groupe, avec des nombres réels (lus, insérés, tenus, rejetés) et un statut final fidèle.
- Ne pas créer automatiquement d'alias.
- Pour chaque nouvelle fiche OSM : affecter `statut_publication='valide'` et `statut_verification='a_verifier'`. Les recherches publiques existantes filtrent sur la publication et l'activité, et exposent explicitement l'état de vérification. La file de modération doit inclure les lieux OSM publiés mais encore à vérifier. Une approbation de modération marque la fiche `verifie` sans modifier sa publication ; un rejet la dépublie (`refuse`) et la désactive sans suppression destructive.
- Enregistrer les champs inconnus comme NULL ou dans les métadonnées de provenance, selon le schéma existant ; ne jamais inventer une commune, une catégorie ou un nom officiel.
- Les collisions nominales ne bloquent pas automatiquement une fiche si les coordonnées et l'identité démontrent qu'il s'agit d'un autre lieu. En revanche, un doublon spatial plausible ou une identité ambiguë non résolue reste `held`.
- Ne pas modifier les fiches, les catégories, les seeds, la logique métier, la visibilité publique ou les données d'utilisateurs.

## Vérification après écriture

Après chaque groupe :

1. relire chaque identité OSM écrite et sa fiche ;
2. vérifier les liens `place_sources` et la provenance ;
3. comparer le nombre attendu au nombre réellement inséré ;
4. confirmer qu'aucune fiche existante n'a changé ;
5. enregistrer le résultat et les éventuels écarts dans le journal du groupe ;
6. arrêter le lot si un contrôle échoue ; ne pas enchaîner avec le groupe suivant.

L'import est considéré réussi uniquement après cette vérification read-after-write.

## Importeur national existant : interdit pour ces lots

`infra/scripts/import-niger-osm-production.py` traite le snapshot Geofabrik complet de 19 112 lignes. Il insère tous les candidats absents, attribue des états de publication/vérification par défaut, utilise des catégories synthétiques et écrit dans `places`, `place_sources` et `data_import_runs`. Il n'est pas un importeur sélectif de groupes validés et ne doit pas être exécuté pour cette procédure.

Le snapshot Geofabrik de 19 112 lieux et le lot de 26 candidats HOT examinés dans la revue documentaire sont deux périmètres différents. Ils ne doivent pas être confondus.

## État au moment de la création

- 26 identités du lot HOT ont été comparées à la production : aucune identité OSM exacte n'était présente lors du dernier contrôle.
- Les collisions nominales doivent être réévaluées avec les coordonnées et les identités géographiques ; elles ne justifient ni fusion automatique ni exclusion automatique.
- Les 22 autres ne sont pas automatiquement validés ; le rapprochement spatial et les autres critères doivent être complétés.
- Aucun groupe n'est autorisé à être inséré sans manifeste nominatif, provenance et mapping sûr des statuts publié/non vérifié.
- Aucun import D1 n'a été effectué au cours de cette étape.

## Journal des groupes

| Groupe | Périmètre | Intégrables | Insérés | Vérification après écriture | État |
|---|---|---:|---:|---|---|
| Aucun | — | 0 | 0 | Non applicable | En attente de validation |



---

## Extension de périmètre — snapshot national OSM Niger

Mise à jour opérationnelle du 17 décembre 2026, à la demande du propriétaire UPK :

- Le périmètre de travail inclut désormais **l'ensemble du snapshot national de 19 112 objets candidats** répartis dans 28 fichiers, et non uniquement le lot de 26 identités HOT précédemment examiné.
- Tout objet disposant d'une identité OSM exploitable, de coordonnées valides, d'une désignation (y compris une désignation explicite « sans nom ») et d'une catégorie UPK existante peut être ajouté publié, à vérifier.
- Les champs administratifs inconnus restent NULL ; les tags OSM, l'URL source, la licence, la date du snapshot et le marqueur `nom_absent` sont conservés.
- Les fiches nouvelles reçoivent exclusivement `statut_publication='valide'` et `statut_verification='a_verifier'`. Elles sont publiques immédiatement, mais ne sont ni déclarées vérifiées ni fiables par l'import.
- Les identités OSM déjà présentes sont conservées sans écrasement. Une collision d'identifiant interne, une coordonnée invalide ou une catégorie absente de la taxonomie est comptabilisée comme tenue pour traitement, jamais corrigée par invention.
- La procédure n'effectue aucun rapprochement ou fusion automatique sur le seul nom. Les signalements et la modération restent le mécanisme de correction après intégration.

## État technique de l'import national

Le script `infra/scripts/import-niger-osm-production.py` a été sécurisé pour fonctionner en prévisualisation par défaut ; les écritures exigent explicitement `--apply`. Il conserve les statuts de modération sûrs, vérifie les identités OSM et les identifiants internes, et enregistre les liens de provenance de manière idempotente.

Le workflow `.github/workflows/import-niger-osm-production.yml` est désormais déclenché manuellement. Son option d'écriture en production est désactivée par défaut ; l'activation explicite nécessite le secret GitHub `CLOUDFLARE_API_TOKEN`. Le contrôle préalable seul ne modifie pas D1.

**Important :** la mise à jour du code et du workflow ne signifie pas que les 19 112 objets ont été écrits dans D1. L'import de production ne sera considéré terminé qu'après exécution du workflow avec écriture activée et vérification des enregistrements effectivement insérés.


### Mapping de taxonomie avant import (17 décembre 2026)

La comparaison avec les 80 catégories existantes en production a révélé un seul libellé source non identique : `poste-sante`. Il est rattaché à la catégorie UPK existante `sante` (« Santé »), sans perdre son libellé source : les deux slugs sont conservés dans les métadonnées de la fiche. Aucune nouvelle catégorie médicale n'est inventée et les autres catégories doivent correspondre exactement à la taxonomie de production.
