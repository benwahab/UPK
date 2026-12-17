# Import D1 incrémental des groupes HOT Niger

Date : 17 décembre 2026  
Dépôt : `benwahab/UPK` · branche `main`  
Périmètre : lieux HOT/OSM candidats du Niger uniquement.

## Décision opérationnelle

À compter de cette revue, l'intégration se fait **par groupes de lieux individuellement validés**, et non par import national en bloc. Lorsqu'un groupe passe tous les contrôles ci-dessous, il peut être inséré dans la D1 de production sans attendre la fin de la revue des autres groupes. Les candidats non validés restent hors de D1.

Cette procédure ne change ni les règles métier, ni les seeds, ni la taxonomie, ni les règles de modération/publication.

## Définition d'un groupe validé

Un groupe est validé seulement si, pour chaque objet, le dossier contient :

1. **Identité source** : fournisseur, instantané/version, licence, attribution, type OSM et identifiant OSM exact.
2. **Identité du lieu** : preuve que l'objet cartographique désigne bien l'établissement autonome attendu (et non un bâtiment annexe, un service interne, une résidence, une partie de campus ou une ancienne emprise).
3. **Preuve d'existence et de statut** : source institutionnelle ou indépendante pertinente, suffisamment récente selon la nature du lieu. Une preuve historique est étiquetée comme telle.
4. **Catégorie** : catégorie UPK existante justifiée par la preuve. Aucun slug ni catégorie ne doit être inventé ou détourné.
5. **Géographie administrative** : région, département et commune rapprochés du référentiel INS ; aucun rattachement n'est déduit du seul code HOT ou d'une approximation.
6. **Déduplication** : contrôle exact `(osm_type, osm_id)`, noms normalisés et alias, puis examen spatial des candidats et des fiches UPK proches. Un nom identique ou une proximité ne constitue jamais une clé de fusion.
7. **Provenance** : URL(s), date(s) de consultation, version de la source, licence et justification de décision conservées.
8. **Décision par objet** : statut explicite `confirmed`, `held` ou `rejected`, avec motif. Seuls les objets `confirmed` entrent dans le lot.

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

- N'utiliser que les identités explicitement `confirmed` dans le manifeste gelé du groupe.
- Écrire uniquement les nouvelles fiches absentes ; ne pas faire d'upsert destructif sur les fiches existantes.
- Conserver les tags OSM originaux, l'identité source, la licence, l'attribution, la date du snapshot et les URL de preuve.
- Créer la provenance `place_sources` de façon idempotente.
- Enregistrer un `data_import_runs` distinct par groupe, avec des nombres réels (lus, insérés, tenus, rejetés) et un statut final fidèle.
- Ne pas créer automatiquement d'alias.
- Ne pas définir `statut_publication='valide'` ni `statut_verification='source_fiable'` par simple héritage de la fiabilité de la source. Le mapping des états doit respecter le flux de modération UPK existant et être vérifié dans le code avant le premier lot.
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
- 4 candidats ont une collision nominale non résolue et restent bloqués : `way/503796364`, `way/300680052`, `way/300680050`, `node/10997085732`.
- Les 22 autres ne sont pas automatiquement validés ; le rapprochement spatial et les autres critères doivent être complétés.
- Aucun groupe n'est autorisé par ce document à être inséré sans son manifeste nominatif validé.
- Aucun import D1 n'a été effectué au cours de cette étape.

## Journal des groupes

| Groupe | Périmètre | Confirmés | Insérés | Vérification après écriture | État |
|---|---|---:|---:|---|---|
| Aucun | — | 0 | 0 | Non applicable | En attente de validation |

