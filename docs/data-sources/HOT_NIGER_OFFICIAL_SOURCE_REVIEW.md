# Revue des sources officielles — présélection HOT Niger

Date : 17 décembre 2026  
Dépôt : `benwahab/UPK`, branche `main`

## Portée et précautions

Cette note documente une première vérification documentaire des candidats HOT non appariés. Elle ne constitue ni une validation terrain ni une confirmation de correspondance spatiale entre une entité officielle et un objet OSM. Les noms seuls ne servent jamais à fusionner ou à importer des fiches.

- Aucun accès ni écriture à la D1 de production.
- Aucun changement de seed, de taxonomie ou de règle métier.
- Aucune coordonnée ou information de localisation sensible reproduite.
- Les identifiants OSM sont conservés uniquement pour traçabilité interne.
- « Existence attestée » signifie que la source confirme l'existence d'une institution de ce nom/type ; l'identité de l'objet OSM reste à vérifier séparément.

## Sources nationales de référence repérées

### Santé

1. **Annuaire des statistiques sanitaires 2025**, publié via l'INS :  
   https://stat-niger.org/wp-content/uploads/annuaire_bulletin/annuaire/ministere_sante/Annuaire_Statistiques_Sanitaire_2025.pdf  
   Il décrit l'organisation du premier niveau : l'aire de santé du CSI regroupe le CSI et ses formations sanitaires satellites, dont les cases de santé et les salles/cabinets de soins privés rattachés.
2. **Carte sanitaire digitale du Niger**, présentée par le ministère de la Santé et alimentée principalement par DHIS2 :  
   https://www.cartesanitaireniger.org/
3. **Présentation du ministère de la Santé et de l'Hygiène publique** :  
   https://www.msppas.ne/?page_id=176  
   Elle distingue notamment CSI, cases de santé, hôpitaux de district et établissements privés.

Conséquence pour le tri : « CSI », « case de santé », « cabinet », « maternité », « laboratoire », « centre de transfusion » et « point de collecte » ne sont pas des libellés interchangeables. Un tag OSM générique `healthcare=yes` ne prouve ni le statut, ni le niveau, ni le fonctionnement de la structure.

### Éducation et formation professionnelle

1. **Annuaire statistique de l'Éducation nationale 2024–2025**, ministère :  
   https://info.education.gouv.ne/wp-content/uploads/2026/09/MEN-2025Annuaire_MENAPL_2024_2025_version_finale_valide.pdf
2. **Répertoire des écoles et instituts de Niamey**, ministère de l'Enseignement et de la Formation techniques et professionnels :  
   https://meftp.gouv.ne/etablissements/ecoles-%26-instituts-region-etablissements.php?id=5%3FidTypeEtablissement%3D1
3. **Annuaire statistique EFTP 2024–2025**, ministère :  
   https://www.meftp.gouv.ne/accueil/
4. Le ministère de l'Éducation a mentionné le **Lycée Issa Korombé** dans ses activités officielles en 2026 :  
   https://info.education.gouv.ne/2026/09/15/preparatifs-de-la-rentree-scolaire-2026-2027-la-ministre-dr-elisabeth-sherif-lance-lacheminement-des-fournitures-et-manuels-scolaires/
5. L'UNESCO décrit le régime déclaratif applicable aux écoles coraniques et de catéchisme au Niger :  
   https://gem-report-education-profiles.unesco.org/fr/afrique-sub-saharienne/niger/_acteurs-non-etatiques-dans-leducation.html

## Résultats préliminaires — 9 candidats éducatifs lexicaux

| Identité OSM | Nom dans HOT | Résultat documentaire | Décision provisoire |
|---|---|---|---|
| `way/493400749` | Centre de Formation Professionnelle et Technique | Le ministère publie un répertoire de centres EFTP et cite plusieurs CFPT, mais aucune correspondance nominative certaine avec ce libellé précis n'a été établie. | À confirmer ; ne pas importer. |
| `way/38846044` | Lycée Issa Korombé | Le ministère cite explicitement le lycée dans une activité officielle de 2026. | Existence du lycée attestée ; correspondance avec l'emprise OSM non confirmée. |
| `way/387385407` | CSP/HIKIMA | Aucune preuve officielle nominative suffisamment précise retrouvée dans cette première passe. | À confirmer. |
| `way/1091531382` | École Coranique | Les sources de l'UNESCO confirment que les écoles coraniques sont une forme d'enseignement existante et soumise à déclaration au Niger ; cela ne confirme pas cet objet précis. | Type plausible ; identité de l'établissement à confirmer. |
| `way/1091587611` | École Coranique | Même constat ; ne pas fusionner avec l'objet précédent sur la seule similitude du nom. | Type plausible ; identité de l'établissement à confirmer. |
| `way/503796364` | Ecole centre | Libellé trop générique ; aucune preuve nominative précise retrouvée. | À confirmer. |
| `way/300680052` | Escola Mista | Libellé ambigu ; aucune preuve officielle précise retrouvée. | À confirmer. |
| `way/300680050` | Escola Mista | Libellé identique à un autre objet, mais identité OSM distincte ; aucune fusion par nom. | À confirmer séparément. |
| `way/330629717` | Cité Universitaire | Le libellé évoque une résidence ou une composante de campus plutôt qu'un établissement d'enseignement autonome. | Reclasser en composant de campus / résidence à vérifier ; retirer des candidats « établissement ». |

**Bilan prudent :** une institution nommée, le Lycée Issa Korombé, est attestée par une source ministérielle ; les sources confirment aussi que les écoles coraniques constituent un type d'établissement reconnu dans le contexte nigérien. Aucun de ces éléments ne suffit à authentifier l'identité spatiale d'un objet OSM. Les autres noms restent non vérifiés. « Cité Universitaire » est un faux positif probable de la présélection lexicale.

## Résultats préliminaires — pistes santé

Les 62 pistes santé du pré-tri restent une liste de contrôle, pas 62 établissements confirmés. La documentation sanitaire nationale confirme les catégories et leur organisation, mais la première passe de recherche n'a pas encore établi une correspondance nominative officielle pour chacune des 62 entités.

Points de vigilance déjà visibles dans la file :
- Les noms génériques « CSI », « Case de santé » ou « Centre de santé » ne permettent pas une identification univoque.
- Les cabinets privés doivent rester distincts des structures publiques.
- Les maternités peuvent être autonomes ou être des services d'un établissement plus large.
- Laboratoires, collecte d'échantillons, soins infirmiers et transfusion sont des services spécialisés ; ne pas les transformer automatiquement en CSI ou centre de santé.
- Des noms répétés (par exemple « Cité Fayçal » ou « Akla ») ne justifient aucune fusion sans identité OSM exacte et contrôle indépendant.

La carte sanitaire digitale et les annuaires du ministère/INS sont les sources prioritaires pour la suite. Une correspondance sera considérée comme confirmée seulement si le nom/type, l'unité administrative et des éléments d'identification suffisants concordent ; l'identité OSM devra ensuite être contrôlée séparément sans exposer les coordonnées dans les rapports publics.

## Prochaine étape de validation

1. Exploiter la carte sanitaire digitale et les tableaux détaillés de l'annuaire 2025 pour vérifier les noms de CSI, cases de santé, cabinets et hôpitaux.
2. Pour les candidats scolaires, rechercher les listes nominatives officielles par région/type et distinguer les établissements des emprises de bâtiments.
3. Consigner chaque décision avec source, date, niveau de preuve et statut de correspondance OSM.
4. Conserver « non vérifié » lorsque la preuve manque ; ne jamais compléter un nom, statut ou code administratif par supposition.
5. Soumettre toute proposition d'intégration à une autorisation distincte.

**État :** revue documentaire initiale effectuée ; aucune donnée importée, aucune modification de seed ou de base de production, aucun déploiement.
