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


## Deuxième passe — vérifications nominatives santé (17 décembre 2026)

### Ce que les sources nationales permettent de confirmer

L'**Annuaire des statistiques sanitaires 2025**, édition 2026, est la référence statistique la plus récente repérée. Son tableau 13 dénombre les infrastructures publiques et privées fonctionnelles par district sanitaire au 31 décembre 2025, avec des catégories distinctes : CSI types I et II, cases de santé (CS), hôpitaux, cliniques/polycliniques, salles de soins, cabinets de soins et cabinets médicaux. Le tableau est agrégé par district ; il ne suffit donc pas à valider individuellement les 62 objets HOT.  
Source : https://stat-niger.org/wp-content/uploads/annuaire_bulletin/annuaire/ministere_sante/Annuaire_Statistiques_Sanitaire_2025.pdf (tableau 13, chapitre IV).

La carte sanitaire digitale du ministère est principalement alimentée par DHIS2 et constitue le point de contrôle nominatif prioritaire : https://www.cartesanitaireniger.org/

Le ministère décrit également un réseau distinct de CSI, cases de santé, hôpitaux de district et établissements privés : https://www.msppas.ne/?page_id=176

### Candidats dont le nom est corroboré par une source publique ou institutionnelle

| Identité OSM | Nom HOT | Source indépendante | Conclusion prudente |
|---|---|---|---|
| `node/10210162431` | CSI de Téra | Le journal public Le Sahel/ONEP décrit le CSI urbain de Téra en juillet 2025 ; une dépêche ANP de décembre 2026 confirme des activités sanitaires et l'hôpital de district à Téra. | Le nom/type CSI à Téra est attesté. L'identité du nœud OSM précis et son emplacement restent à rapprocher de la carte sanitaire. |
| `way/602566166` | CSI Yantala | Le ministère de la Santé cite le CSI Yantala en décembre 2023 ; l'ANP et Le Sahel/ONEP l'avaient également documenté dans des visites officielles antérieures. | Le nom/type est attesté. L'identité de l'emprise OSM reste à vérifier. |
| `node/10963211294` | CSI gamkaley | L'ANP cite le CSI Gamkallé lors d'une visite ministérielle en octobre 2020 ; une dépêche de 2017 cite également Gamkalley parmi les CSI de Niamey. | Correspondance de nom très plausible malgré les variantes d'orthographe ; contrôle de l'objet OSM et de la fiche sanitaire encore requis. |
| `way/1115824467` | Hopital COMINAK | Des sources documentent l'ancien hôpital COMINAK et sa rétrocession à l'État. En 2026, le district sanitaire d'Arlit est décrit comme installé dans les anciens locaux de l'hôpital. | Ne pas enregistrer automatiquement comme hôpital privé ou hôpital COMINAK actuellement fonctionnel. Le site a connu un changement d'usage/statut ; vérifier la désignation actuelle dans le référentiel sanitaire. |

Sources :
- CSI de Téra : https://www.lesahel.org/acces-aux-services-et-soins-de-sante-a-tera-les-piliers-du-systeme-de-sante-local/ ; https://anp.ne/tillaberi-le-ministre-de-la-sante-visite-les-infrastructures-sanitaires-de-tessa-et-de-tera/
- CSI Yantala : https://www.msppas.ne/?p=1365776 ; https://anp.ne/le-ministre-de-la-sante-visite-trois-centres-de-sante-de-niamey/
- CSI Gamkallé : https://anp.ne/visite-dans-les-csi-de-niamey-la-prise-en-charge-du-paludisme-est-gratuite-ministre-sante/ ; https://anp.ne/le-ministre-de-la-sante-visite-trois-centres-de-sante-de-niamey/
- Ancien hôpital COMINAK / changement d'usage : https://www.lesahel.org/agadez-defis-energetiques-le-prefet-du-departement-darlit-visite-le-district-sanitaire/ ; https://www.studiokalangou.org/109480-problematique-sur-la-delocalisation-du-district-sanitaire-darlit

### Candidats non corroborés dans cette passe

Les recherches exactes sur les autres noms de la file n'ont pas permis de trouver une source ministérielle ou un annuaire public nominatif suffisamment précis. Ils restent **non vérifiés**, et non « inexistants ». Les noms génériques « CSI », « Case de santé » et « Centre de santé » sont intrinsèquement insuffisants pour identifier une structure. Les noms locaux repérés dans OSM (par exemple Baram Dewi, Ngaroua, Dewa, N'gagam, Bambeye, Samo, Mafari, Abdouga, Geza, Garanga Marake, Geuley, Zarmodo, Lakani, Kaoura Abdou, Bilabrine, Kindedji, Kombo, Aggogh ou Tillia) demandent une consultation nominative de la carte sanitaire ou une confirmation de la direction régionale/district concerné. Une présence sur une carte dérivée d'OSM n'est pas une validation indépendante.

Les cabinets de soins privés (Sawki, Mayaki, Iman, Fatouma, Dan Zamakoira, Ounteini, Kaocen, Goya, Maraka) et les maternités doivent être examinés dans leur propre catégorie ; aucune preuve suffisante n'autorise ici à les assimiler à des CSI. Les structures spécialisées (laboratoire, collecte d'échantillons, transfusion, soins infirmiers) restent hors de la catégorie « établissement général » tant que leur statut n'est pas établi.

### Bilan mis à jour

- **3 candidats** ont un nom/type corroboré par des sources publiques/institutionnelles (CSI de Téra, CSI Yantala, CSI Gamkallé), sans validation de l'identité spatiale de leur objet OSM.
- **1 objet** (ancien hôpital COMINAK) nécessite une revue de changement de statut/usage ; ne pas l'étiqueter comme hôpital actuellement actif sur cette seule base.
- Les autres candidats santé restent non vérifiés individuellement.
- L'annuaire 2025 fournit des totaux fonctionnels par district, mais pas une liste nominative permettant de certifier les 62 objets.
- Aucune coordonnée n'est reproduite dans cette note ; aucun objet n'est importé ou enrichi automatiquement.

**Décision :** ne pas transformer cette revue documentaire partielle en validation des 62 objets. La prochaine preuve décisive doit provenir d'une correspondance dans la carte sanitaire/DHIS2 ou d'une confirmation du district/région, puis d'un rapprochement interne de l'identité OSM.


### Complément de vérification — Lazaret et Bambeye

Une recherche nominative supplémentaire a apporté deux éléments :

| Identité OSM | Nom HOT | Source | Niveau de preuve |
|---|---|---|---|
| `node/5481567800` | Centre de Santé Intégré de Lazaret | Le Sahel/ONEP rapporte une visite du ministre de la Santé au CSI de Lazaret le 1er avril 2026, dans le cadre du suivi de sa mise en fonction. | Nom/type confirmé par source publique récente ; correspondance de l'objet OSM à vérifier dans DHIS2. |
| `node/13310638080` | CSI Bambeye | L'annuaire statistique sanitaire 2020 cite « CSI Bambeye » comme site sanitaire du district de Tahoua. | Attestation officielle historique ; statut actuel à revérifier dans la carte sanitaire 2025/2026. |

Sources :
- Lazaret : https://www.lesahel.org/visite-du-ministre-de-la-sante-et-de-lhygiene-publique-faire-le-point-sur-le-fonctionnement-des-quatre-nouveaux-hopitaux-de-district-a-niamey/
- Bambeye : https://snis.ne/wp-content/uploads/2022/10/Annuaire_Statistiques_2020.pdf (tableau des sites sanitaires, district de Tahoua).

**Bilan santé ajusté :** quatre noms de CSI disposent désormais d'une corroboration publique récente (Téra, Yantala, Gamkallé et Lazaret) ; Bambeye dispose d'une attestation officielle plus ancienne. L'hôpital COMINAK demeure un cas de changement de statut/usage, et non une confirmation d'hôpital actif. Dans tous les cas, ces preuves attestent le nom/type dans une source, pas encore que la géométrie ou l'identifiant OSM désigne bien l'établissement concerné.


### Troisième passe — Tillia et candidats de Tahoua (17 décembre 2026)

Une vérification complémentaire permet de renforcer le dossier de Tillia, sans confondre preuve de l'établissement et preuve de l'objet cartographique :

| Identité OSM | Nom HOT | Sources | Conclusion |
|---|---|---|---|
| `node/10923495098` | CSI de Tillia | Le CICR documente explicitement les activités de soins du CSI de Tillia (et de Telemcès) en 2021 ; l'Annuaire statistique sanitaire 2018 dénombre trois CSI dans la commune/district de Tillia. Une dépêche ANP de juillet 2026 mentionne encore le district sanitaire de Tillia et le CSI de Telemcès. | Existence d'un CSI de Tillia corroborée par une source humanitaire et un annuaire officiel historique ; activité actuelle et identité exacte du nœud OSM non établies. |
| `node/2507127859` | CSI de Samo | Les résultats publics retrouvés renvoient essentiellement à des cartes dérivées d'OpenStreetMap. | Non vérifié indépendamment. |
| `node/13310657329` | CSI de Mafari | Les résultats publics retrouvés renvoient essentiellement à des cartes dérivées d'OpenStreetMap. | Non vérifié indépendamment. |
| `node/13310635442` | CSI Mamari Forage | Aucune source institutionnelle nominative suffisamment précise retrouvée dans cette passe. | Non vérifié. |
| `way/789897745` | CSI Kindedji | Aucune source institutionnelle nominative suffisamment précise retrouvée ; les cartes consultées dérivent d'OSM. | Non vérifié. |
| `way/932515300` | CSI Baram Dewi | Aucune source institutionnelle nominative suffisamment précise retrouvée ; les cartes consultées dérivent d'OSM. | Non vérifié. |

Sources :
- CICR, bilan des activités au Niger en 2021, mentionnant les consultations curatives et l'appui aux CSI de Tillia et Telemcès : https://www.icrc.org/sites/default/files/wysiwyg/Niger/faitschiffres_agadez_bilan_21.pdf
- INS/Ministère de la Santé, Annuaire statistique sanitaire 2018, tableau indiquant trois CSI pour Tillia : https://stat-niger.org/wp-content/uploads/publication_sectorielle/annuaire/sante/Annuaire_Statistiques_2018_final.pdf
- ANP, fin de mission ministérielle à Tahoua, 1er juillet 2026, mentionnant le district sanitaire de Tillia et le CSI de Telemcès : https://anp.ne/fin-de-la-mission-de-terrain-du-ministre-de-la-sante-et-de-lhygiene-publique-a-tahoua-le-ministre-garba-hakimi-dresse-un-bilan-positif-des-progres-enregistres-dans-la-mise-en-oeuvre-du-pdss-2022-2/

**Bilan de cette passe :** Tillia gagne une corroboration institutionnelle/humanitaire supplémentaire, mais la preuve est partiellement historique et ne valide pas l'objet OSM précis. Samo, Mafari, Mamari Forage, Kindedji et Baram Dewi restent non vérifiés faute de source indépendante nominative. Les fiches Mapcarta/OSM ne sont pas comptées comme preuves indépendantes. Aucun statut de fonctionnement actuel n'est déduit d'une simple mention historique.


### Quatrième passe — rapprochement avec l'Annuaire sanitaire 2025 (17 décembre 2026)

Une lecture nominative du tableau 134 de l'Annuaire des statistiques sanitaires 2025 (édition autorisée à la publication par l'INS le 16 juillet 2026) apporte des confirmations supplémentaires. Le tableau présente les sites prescripteurs d'ARV et les structures sanitaires déclarantes au 31 décembre 2025. Il s'agit d'une preuve d'activité/déclaration sanitaire pour les sites cités, mais pas d'une preuve de correspondance spatiale avec l'objet OSM.

| Identité OSM | Nom HOT | Entrée nominative dans l'annuaire 2025 | Décision |
|---|---|---|---|
| `way/789897748` | CSI Dewa | « CSI Dewa », district de Diffa, tableau 134. | Nom/type et activité déclarée en 2025 corroborés ; identité exacte de l'objet OSM à vérifier. |
| `node/13310635442` | CSI Mamari Forage | « CSI Mamari Forage », district de Diffa, tableau 134. | Nom/type et activité déclarée en 2025 corroborés ; identité exacte de l'objet OSM à vérifier. |
| `way/789897746` | CSI N'gagam | « CSI N’Gagam », district de Diffa, tableau 134. | Nom/type et activité déclarée en 2025 corroborés malgré la variante typographique ; identité exacte de l'objet OSM à vérifier. |
| `node/13310638080` | CSI Bambeye | « CSI Bambeye », district de Tahoua, tableau 143 (sorties hospitalières 2025). | **Correction :** Bambeye n'est pas seulement une attestation historique de 2020 ; l'annuaire 2025 le cite encore nominativement. Cela corrobore une activité sanitaire déclarée en 2025, sans valider l'identité spatiale OSM. |

Le tableau 134 cite également CSI Yantala Haut, CSI Lazaret et CSI Gamkallé dans les structures déclarantes de Niamey, renforçant les corroborations précédentes. Pour Téra, l'annuaire cite « HD Téra » dans le tableau 134 et le tableau 143 ; cela confirme l'hôpital de district, mais ne doit pas être confondu avec le candidat OSM « CSI de Téra ».

**Source primaire :** Ministère de la Santé et de l’Hygiène Publique, *Annuaire des statistiques sanitaires Niger 2025*, édition 2026, tableaux 134 (pp. 184–186) et 143 (sorties hospitalières), autorisation INS du 16 juillet 2026 : https://stat-niger.org/wp-content/uploads/annuaire_bulletin/annuaire/ministere_sante/Annuaire_Statistiques_Sanitaire_2025.pdf

### Résultat de la quatrième passe

Trois candidats supplémentaires (Dewa, Mamari Forage et N’Gagam) disposent désormais d'une attestation nominative dans une source officielle de 2025. Bambeye passe du statut « preuve historique » à « activité déclarée en 2025 ». Le total des candidats santé dont le nom/type ou l'activité disposent d'une corroboration publique/institutionnelle est de **9** : Téra, Yantala, Gamkallé, Lazaret, Bambeye, Tillia, Dewa, Mamari Forage et N’Gagam. Ce total ne signifie pas que les neuf objets OSM correspondants sont validés : leurs identités spatiales restent à contrôler séparément.



### Cinquième passe — autres sites nommés dans le tableau 134 (17 décembre 2026)

Une nouvelle lecture ciblée du tableau 134 du même annuaire a fait ressortir trois autres sites prescripteurs nommés dans le district de Diffa et celui de N’Guigmi :

| Nom exact dans l'annuaire 2025 | District indiqué | Donnée publiée | Rapprochement HOT/OSM |
|---|---|---|---|
| CSI Gueskérou | Diffa | Patients sous ARV déclarés en 2025 | Aucun objet HOT/OSM candidat n'est attribué sur la seule base du nom dans cette passe. |
| CSI N’Garwa | Diffa | Patients sous ARV déclarés en 2025 | Ne pas assimiler automatiquement à « Ngaroua » dans la file HOT : la variante doit être vérifiée auprès du référentiel sanitaire et par identité OSM. |
| CSI Bilabrim | N’Guigmi | Patients sous ARV déclarés en 2025 | Ne pas assimiler automatiquement à « Bilabrine » dans la file HOT : la différence d'orthographe ne prouve pas qu'il s'agit du même site. |

Ces trois entrées confirment que les sites sont nommément déclarés dans l'annuaire sanitaire 2025. Le tableau 134 porte sur les sites prescripteurs d'ARV ; il ne constitue pas un inventaire exhaustif des CSI et ne démontre pas, à lui seul, le statut administratif complet ni l'emplacement exact de chaque structure. La présence dans ce tableau atteste une activité déclarée dans le système sanitaire pour l'année 2025.

**Source primaire :** Ministère de la Santé et de l’Hygiène Publique, *Annuaire des statistiques sanitaires Niger 2025*, édition 2026, tableau 134, p. 185 : https://stat-niger.org/wp-content/uploads/annuaire_bulletin/annuaire/ministere_sante/Annuaire_Statistiques_Sanitaire_2025.pdf

**Bilan de la cinquième passe :** trois noms officiels supplémentaires sont identifiés, mais aucune correspondance OSM n'est validée pour eux. Les variantes N’Garwa/Ngaroua et Bilabrim/Bilabrine restent des rapprochements à instruire, pas des synonymes retenus. Aucun enrichissement automatique ni import n'est effectué.


### Sixième passe — corroboration historique du CSI Lakani (17 décembre 2026)

Un rapport narratif du projet RECOSOC (période du 6 décembre 2019 au 5 décembre 2020), consacré aux activités communautaires de lutte contre la malnutrition dans les communes de Bosso et N’Gourti, énumère huit villages/aires de santé à N’Gourti, dont **Lakani**, en précisant qu'un CSI est associé à chacun des villages retenus.

| Identité OSM candidate | Nom HOT | Source indépendante | Conclusion prudente |
|---|---|---|---|
| `node/13310672529` | CSI Lakani | Rapport narratif RECOSOC, année 1 (2019–2020), page 13 : Lakani figure dans la liste des villages rattachés chacun à un CSI dans la commune de N’Gourti. | Existence historique d'un CSI associé à Lakani corroborée. Le rapport ne prouve ni son fonctionnement actuel ni que le nœud OSM candidat représente exactement ce CSI. |

**Source :** Rapport narratif intermédiaire RECOSOC, année 1, période du 6 décembre 2019 au 5 décembre 2020, p. 13 : https://care.at/wp-content/uploads/2023/07/Rapport-narratif-intermediaire-RECOSOC-Annee1.pdf

Le résultat cartographique public associé au candidat identifie l'objet comme un point OSM nommé « CSI Lakani », mais cette représentation dérive d'OpenStreetMap et ne constitue donc pas une seconde preuve indépendante. Le contrôle d'identité OSM reste à faire en interne.

**Bilan de la sixième passe :** Lakani peut sortir de la catégorie « aucune corroboration indépendante » et passer en « preuve historique à revérifier ». Aucune conclusion n'est tirée sur son activité en 2025/2026. Aucun rapprochement par coordonnées, enrichissement ou import n'est effectué.


### Septième passe — contrôle des variantes et candidats encore non corroborés (17 décembre 2026)

Cette passe a ciblé les noms Ngaroua, Geza, Geuley, Zarmodo et Aggogh, ainsi que les différences d'orthographe observées dans les sources.

| Candidat de la file HOT | Résultat de la recherche indépendante | Décision |
|---|---|---|
| CSI Ngaroua (objet OSM référencé publiquement comme `way/789897749`) | L'annuaire sanitaire 2025 nomme **CSI N’Garwa** dans le district de Diffa, tandis que la carte publique dérivée d'OSM affiche **CSI Ngaroua**. Aucune source officielle consultée ne fournit de table de correspondance entre ces deux graphies ou identités. | **Non rapproché.** Ne pas considérer N’Garwa et Ngaroua comme synonymes sans confirmation du district sanitaire ou du référentiel DHIS2. |
| CSI Geza | Les résultats consultés montrent surtout des pages cartographiques reprenant OSM ; aucune preuve officielle nominative suffisamment précise n'a été trouvée dans cette passe. | Non vérifié indépendamment. |
| CSI Geuley | Aucun document officiel nominatif suffisamment précis retrouvé dans cette passe. | Non vérifié indépendamment. |
| CSI Zarmodo | Aucun document officiel nominatif suffisamment précis retrouvé dans cette passe. | Non vérifié indépendamment. |
| CSI Aggogh | Aucun document officiel nominatif suffisamment précis retrouvé dans cette passe. | Non vérifié indépendamment. |

Le tableau 134 de l'Annuaire 2025 confirme bien une activité déclarée pour le **CSI N’Garwa** en 2025. Cette confirmation ne valide pas le candidat cartographique « CSI Ngaroua » : une ressemblance orthographique, même dans la même région, ne constitue pas une preuve d'identité. De même, les fiches Mapcarta qui reproduisent des données OpenStreetMap ne sont pas des sources indépendantes pour authentifier les objets HOT/OSM.

**Source primaire :** Ministère de la Santé et de l’Hygiène Publique, *Annuaire des statistiques sanitaires Niger 2025*, tableau 134, p. 185 : https://stat-niger.org/wp-content/uploads/annuaire_bulletin/annuaire/ministere_sante/Annuaire_Statistiques_Sanitaire_2025.pdf

**Bilan de la septième passe :** aucun nouveau candidat OSM n'est promu au statut de correspondance confirmée. N’Garwa reste un site officiel documenté en 2025 ; Ngaroua, Geza, Geuley, Zarmodo et Aggogh restent en attente de preuve nominative et de contrôle d'identité. Aucune coordonnée n'est reproduite, aucune donnée n'est importée et aucun enrichissement automatique n'est effectué.


### Huitième passe — CSI de N’Gourti et réseau historique de villages sanitaires (17 décembre 2026)

Deux sources indépendantes apportent un élément plus solide sur le district de N’Gourti :

1. **Agence Nigérienne de Presse (ANP), février 2026** : lors d'une visite officielle, le ministre de la Santé a visité le CSI de N’Gourti. La dépêche indique qu'une présentation de la carte sanitaire du CSI et des activités menées au cours des deux années précédentes a été faite. Cela constitue une corroboration publique récente de l'existence et d'une activité récente du CSI de N’Gourti.
2. **Rapport RECOSOC, période 2019–2020, page 13** : le rapport indique que huit villages de N’Gourti ont été retenus, « un par Centre de Santé Intégré (CSI) » : N’Gourti, Mitimé, Olo, Yogo, Djouraye, Blahardey, Kossotori et Lakani. Cette source établit un réseau historique d'aires/villages associés à des CSI, mais ne confirme pas leur fonctionnement actuel.

| Site ou village cité | Source | Niveau de preuve | Limite |
|---|---|---|---|
| CSI de N’Gourti | ANP, février 2026 | Existence et activité récente corroborées par une source publique officielle. | L'objet OSM exact reste à identifier et vérifier. |
| Mitimé | RECOSOC 2019–2020 | Village associé à un CSI dans le dispositif documenté. | Preuve historique ; pas de statut actuel confirmé. |
| Olo | RECOSOC 2019–2020 | Village associé à un CSI dans le dispositif documenté. | Preuve historique ; pas de statut actuel confirmé. |
| Yogo | RECOSOC 2019–2020 | Village associé à un CSI dans le dispositif documenté. | Preuve historique ; pas de statut actuel confirmé. |
| Djouraye | RECOSOC 2019–2020 | Village associé à un CSI dans le dispositif documenté. | Preuve historique ; pas de statut actuel confirmé. |
| Blahardey | RECOSOC 2019–2020 | Village associé à un CSI dans le dispositif documenté. | Preuve historique ; pas de statut actuel confirmé. |
| Kossotori | RECOSOC 2019–2020 | Village associé à un CSI dans le dispositif documenté. | Preuve historique ; pas de statut actuel confirmé. |
| Lakani | RECOSOC 2019–2020 | Corrobore l'élément déjà consigné dans la sixième passe. | Ne valide toujours pas l'identité du nœud OSM candidat. |

**Sources :**
- ANP, « Diffa : Pose de la première pierre pour la construction de l’hôpital de district de N’Gourti », février 2026 : https://anp.ne/diffa-pose-de-la-premiere-pierre-pour-la-construction-de-lhopital-de-district-de-ngourti/
- Rapport narratif intermédiaire RECOSOC, année 1, 6 décembre 2019–5 décembre 2020, p. 13 : https://care.at/wp-content/uploads/2023/07/Rapport-narratif-intermediaire-RECOSOC-Annee1.pdf

**Bilan de la huitième passe :** le CSI de N’Gourti dispose d'une corroboration publique récente et les sept autres villages listés (Mitimé, Olo, Yogo, Djouraye, Blahardey, Kossotori et Lakani) disposent d'une attestation historique d'association à un CSI. Ces résultats constituent des pistes de vérification nominative dans la carte sanitaire/DHIS2 et dans HOT ; aucun identifiant OSM n'est attribué sans rapprochement exact. Les éléments historiques ne sont pas assimilés à une preuve de fonctionnement en 2025/2026. Aucune coordonnée n'est publiée et aucune donnée n'est importée.


### Neuvième passe — comparaison avec l'Annuaire sanitaire 2023 (17 décembre 2026)

La consultation de l'archive officielle du Système National d'Information Sanitaire a permis de retrouver l'Annuaire des statistiques sanitaires et sociales 2023, version du 17 septembre 2024. Le tableau 29 documente l'utilisation des services curatifs au niveau des CSI par district ; le tableau nominatif des sites prescripteurs (page imprimée 146) fournit plusieurs noms précis pour la région de Diffa.

| Nom exact dans l'annuaire 2023 | District indiqué | Résultat publié | Comparaison avec l'annuaire 2025 |
|---|---|---|---|
| CSI N'Garwa | Diffa | Site nommé dans le tableau des prescripteurs ARV ; 2 patients déclarés dans la colonne correspondante. | Le même nom est repris dans le tableau 134 de l'annuaire 2025. Deux millésimes officiels corroborent donc le nom et une déclaration sanitaire en 2023 et 2025. |
| CSI Gueskerou | Diffa | Site nommé ; 137 patients déclarés dans le tableau correspondant. | Le même site est nommé dans le tableau 134 de l'annuaire 2025. Corroboration sur deux millésimes. |
| CSI Déwa | Diffa | Site nommé ; 1 patient déclaré dans le tableau correspondant. | Le même site est nommé comme CSI Dewa dans le tableau 134 de l'annuaire 2025. Corroboration sur deux millésimes, malgré la variation d'accent. |

Ces entrées constituent une preuve plus forte que la seule mention de 2025 : trois sites de Diffa sont nommément présents dans deux annuaires officiels séparés de deux années. Les chiffres reproduits sont les valeurs du tableau de déclaration ARV et ne doivent pas être interprétés comme le nombre total de patients ou comme une mesure exhaustive de l'activité générale du CSI.

Le même annuaire 2023 présente aussi des indicateurs agrégés de consultations curatives au niveau du district de N'Gourti (tableau 29, page imprimée 62) et nomme l'HD N'Gourti dans le tableau des sites prescripteurs. Cela confirme une activité sanitaire déclarée au niveau du district, mais ne permet pas d'attribuer les consultations à un CSI précis ni de confirmer l'objet OSM du candidat « CSI de N'Gourti ».

Pour les sept villages du réseau historique RECOSOC (Mitimé, Olo, Yogo, Djouraye, Blahardey, Kossotori et Lakani), les recherches textuelles ciblées dans l'annuaire 2023 n'ont pas fait ressortir d'entrée nominative permettant de les requalifier en structures actives en 2023. L'absence de résultat dans ces tableaux ne signifie pas inexistence : ces tableaux sont thématiques et non un répertoire exhaustif de toutes les formations sanitaires.

**Sources primaires :**
- SNIS, *Annuaire des statistiques sanitaires et sociales — Niger 2023*, version du 17 septembre 2024, tableau 29 (page imprimée 62) et tableau des sites prescripteurs (page imprimée 146) : https://snis.ne/wp-content/uploads/2024/10/Annuaire_2023_V17_09_2024.pdf
- Archive officielle des annuaires SNIS, qui répertorie également les éditions 2024 et 2023 : https://snis.ne/annuaires-statistiques/

**Bilan de la neuvième passe :** N'Garwa, Gueskerou et Dewa disposent maintenant d'une corroboration nominative sur deux millésimes officiels (2023 et 2025). Cela ne résout pas les rapprochements orthographiques avec Ngaroua ou Bilabrine et ne valide aucun objet OSM. Aucun identifiant OSM n'est promu sur la seule base de ces noms. L'annuaire 2024 est bien référencé dans l'archive SNIS, mais son contenu nominatif n'a pas encore été exploité de manière assez fiable dans cette passe ; il fera l'objet d'une vérification distincte plutôt que d'inférences à partir de copies secondaires.

Aucune coordonnée n'est publiée ; aucune donnée n'est importée ; aucune écriture D1, modification de règle métier ou déploiement n'est effectué.


### Dixième passe — exploitation de l'Annuaire sanitaire 2024 (17 décembre 2026)

L'archive officielle du SNIS met à disposition l'Annuaire des statistiques sanitaires et sociales 2024, publié sur le portail le 15 avril 2026 et actualisé le 3 décembre 2026. La copie textuelle consultable permet de vérifier plusieurs tableaux de district. En revanche, les extraits consultés ne livrent pas un répertoire nominatif complet des CSI ; les chiffres agrégés ne doivent donc pas être transformés en validations individuelles.

#### Infrastructures fonctionnelles par district au 31 décembre 2024

Le tableau 11 dénombre les CSI de type I et II, les cases de santé et d'autres catégories d'infrastructures par district. Pour la région de Diffa, les valeurs publiées sont :

| District | CSI type I | CSI type II | Total CSI | Cases de santé |
|---|---:|---:|---:|---:|
| Bosso | 2 | 3 | 5 | 16 |
| Diffa | 7 | 13 | 20 | 30 |
| Goudoumaria | 10 | 4 | 14 | 16 |
| Mainé Soroa | 12 | 4 | 16 | 17 |
| N'Gourti | 10 | 1 | 11 | 11 |
| N'Guigmi | 6 | 2 | 8 | 15 |
| **Région Diffa** | **47** | **27** | **74** | **105** |

Ces données corroborent l'existence d'un réseau de CSI fonctionnels déclaré dans chacun de ces districts en 2024. Elles ne donnent pas les noms de toutes les structures et ne permettent pas d'attribuer un de ces totaux à un candidat HOT précis.

#### Complétude et promptitude des formulaires SNIS

Le tableau 9 indique pour 2024 les valeurs suivantes de complétude et de promptitude globales des formulaires SNIS au niveau des districts de la région de Diffa : Bosso 100 % / 96 %, Diffa 100 % / 100 %, Goudoumaria 100 % / 89 %, Mainé Soroa 100 % / 86 %, N'Gourti 100 % / 95 %, N'Guigmi 100 % / 93 %. La note du tableau précise que ces formulaires couvrent les CSI et les structures privées assimilées aux CSI, ainsi que les hôpitaux et privés assimilés aux hôpitaux. Ces indicateurs mesurent la remontée des formulaires, pas la validation de chaque établissement ni son activité clinique individuelle.

#### Comparaison avec les candidats déjà repérés

- **N'Gourti :** le total de 11 CSI et la complétude/promptitude de 100 % / 95 % confirment une remontée SNIS au niveau du district en 2024. Cela renforce le contexte institutionnel du CSI de N'Gourti et du réseau historique RECOSOC, mais ne confirme pas nominativement Mitimé, Olo, Yogo, Djouraye, Blahardey, Kossotori ou Lakani.
- **Diffa :** le total de 20 CSI et les indicateurs SNIS 2024 confirment un réseau sanitaire déclarant au niveau du district. Ils ne permettent pas d'associer individuellement les candidats Dewa, Mamari Forage, N'Gagam, Gueskérou ou N'Garwa à un enregistrement 2024.
- **N'Guigmi :** le total de 8 CSI en 2024 confirme un réseau de CSI dans le district, mais ne valide pas le candidat CSI Bilabrim/Bilabrine.

Les recherches textuelles ciblées sur les noms Geza, Geuley, Zarmodo et Aggogh n'ont pas livré d'entrée nominative exploitable dans les extraits consultés de l'annuaire 2024. Leur statut reste « non corroboré par cette source », et non « inexistant ». Il n'y a pas lieu de déduire une correspondance à partir d'un nom de village, d'un total de district ou d'une proximité géographique.

**Source officielle :** SNIS, *Annuaire des Statistiques Sanitaires et Sociales, Niger 2024*, Direction des Statistiques / Ministère de la Santé et de l'Hygiène Publique, notamment tableau 9 (complétude/promptitude) et tableau 11 (infrastructures fonctionnelles par district) : https://snis.ne/download/annuaire_2024_v03-2_du_30_aout_2025_post-pec-comite-qualite-aa-corrige/ ; archive officielle : https://snis.ne/annuaires-statistiques/

**Bilan de la dixième passe :** l'annuaire 2024 apporte une corroboration statistique solide de la capacité sanitaire et de la remontée SNIS dans les districts de Diffa, N'Gourti et N'Guigmi. Il n'ajoute aucune correspondance nominative vérifiée à un objet HOT/OSM. Les candidats individuels restent donc au statut de preuve nominative 2023/2025, de preuve historique ou de non-vérification selon les sections précédentes. Aucune coordonnée n'est publiée ; aucun import, enrichissement automatique, changement de règle métier ou écriture D1 n'est effectué.


### Onzième passe — bulletins trimestriels SNIS et qualité des déclarations (17 décembre 2026)

L'archive officielle des bulletins d'information du SNIS recense désormais les éditions T1, T2 et T4 2025, ainsi que les éditions T1 à T4 2024. L'édition T3 2025 n'apparaît pas dans la liste consultée. La présence d'un bulletin dans l'archive atteste sa publication, mais ne prouve pas que son contenu contienne un répertoire nominatif de formations sanitaires.

Le bulletin T1 2024 fournit un exemple exploitable de la portée réelle de ces documents :

- Le tableau I (page 3) rapporte les parts de districts ayant une complétude supérieure ou égale à 90 %. Pour le formulaire CSI, la valeur régionale de Diffa est 100 % ; pour les cases de santé, 100 % également. Ces pourcentages portent sur les districts atteignant le seuil, et non sur le pourcentage de CSI individuellement confirmés.
- Le tableau 5 (page 6) indique que 100 % des districts de Diffa atteignent le seuil de promptitude supérieur à 80 % pour les formulaires CSI et CS au T1 2024.
- Le bulletin décrit aussi l'enquête HHFA 2023 : 68 districts sanitaires et 521 établissements ont été enquêtés dans les secteurs public et privé. Cela confirme l'existence d'un dispositif d'évaluation des formations sanitaires, mais les chiffres agrégés du bulletin ne permettent pas d'identifier les candidats HOT.

Ces indicateurs renforcent la fiabilité contextuelle de la remontée SNIS à l'échelle régionale/district. Ils ne permettent pas d'affirmer que Dewa, Mamari Forage, N'Gagam, Gueskérou, N'Garwa, Lakani ou un autre candidat précis a soumis un formulaire. Il faut une ligne nominative, une fiche DHIS2 consultable ou une confirmation du district pour faire ce rapprochement.

La carte sanitaire digitale du ministère se présente comme une plateforme de planification et de régulation de l'offre de soins, principalement alimentée par DHIS2. Elle reste la source de contrôle nominatif prioritaire, mais l'accès public consulté ne fournit pas dans les pages indexées un export vérifiable des identifiants et noms de toutes les formations sanitaires. Aucun accès authentifié, extraction privée ou API non publique n'a été utilisé.

**Sources officielles :**
- Archive SNIS des bulletins trimestriels : https://snis.ne/download-category/bulletins-dinformations/
- Bulletin d'information sanitaire T1 2024, tableaux I et 5, pages 3 et 6 : https://snis.ne/wp-content/uploads/2024/11/Bulletin-T1-2024-VF-6.pdf
- Présentation officielle de la carte sanitaire digitale : https://www.cartesanitaireniger.org/
- Archive SNIS des annuaires et bulletins : https://snis.ne/annuaires-statistiques/

**Bilan de la onzième passe :** aucun nouveau candidat HOT n'est promu sur la base des bulletins trimestriels, car les éléments vérifiés sont des indicateurs agrégés et non des enregistrements nominatifs. Le rapport documente désormais la distinction entre complétude/promptitude régionale, activité d'un établissement précis et identité de l'objet OSM. La prochaine validation individuelle nécessite une fiche sanitaire nominative ou une confirmation administrative du district. Aucune coordonnée n'est publiée ; aucune donnée n'est importée ; aucune écriture D1, modification de règles métier ou déploiement n'est effectué.


### Douzième passe — audit préalable à la migration D1 (17 décembre 2026)

À la demande explicite du propriétaire du projet, la migration des données validées vers la D1 de production est prévue à l'issue de la revue. Cette autorisation ne transforme toutefois pas les candidats incertains en données validées : seules les fiches dont l'identité OSM est contrôlée et dont les attributs/catégories sont compatibles avec le modèle UPK pourront être migrées comme établissements validés. Les pistes historiques, les rapprochements de noms non résolus et les statistiques agrégées restent hors de ce lot validé.

#### Contrôle en lecture seule du schéma D1

La base de production UPK a été inspectée en lecture seule. Les tables principales existantes incluent `places`, `place_sources`, `place_aliases` et `data_import_runs`.

- `places` exige notamment un nom, un nom normalisé, une catégorie, une latitude et une longitude ; les champs `osm_type`, `osm_id`, `source`, `source_url`, `osm_tags`, `statut_publication`, `statut_verification` et `metadata` existent déjà.
- `place_sources` permet de rattacher un fournisseur, un identifiant de source, une URL, une version de jeu de données, une licence, une attribution et un niveau de confiance à une fiche.
- `place_aliases` permet de stocker séparément des variantes de noms, avec leur langue, leur source et leur type.
- `data_import_runs` conserve un journal de lots avec volumes lus/insérés/mis à jour/fusionnés/mis en attente/rejetés et statut d'exécution.

Aucune donnée métier n'a été écrite pendant cet examen ; les lectures ont retourné zéro ligne écrite.

#### Audit du script de production existant

Le script `infra/scripts/import-niger-osm-production.py` ne doit pas être réutilisé tel quel pour migrer les seuls candidats documentaires de cette revue :

1. Il lit un snapshot complet Geofabrik daté du 8 décembre 2026 (19 112 enregistrements attendus), et non le petit lot de candidats ayant fait l'objet d'une revue officielle.
2. Il insère les nouvelles fiches avec `statut_publication='valide'` et `statut_verification='source_fiable'` par défaut, sans démontrer que chaque objet a fait l'objet du contrôle documentaire nominatif et du rapprochement OSM exigés ici.
3. Il utilise une catégorie synthétique lorsque nécessaire et marque `needs_admin_mapping`, ce qui ne doit pas être confondu avec une validation complète de la catégorie ou du rattachement administratif.
4. Il réalise des insertions de lots dans `places` et `place_sources` et met à jour le journal d'import. Il s'agit donc d'un chemin d'écriture de production, pas d'un outil d'audit en lecture seule.

Le script `infra/scripts/compare-osm-candidates-with-production-d1.py` est explicitement un outil de comparaison en lecture seule par identité exacte `osm_type + osm_id`. Il constitue une étape préalable utile, mais ne réalise pas la migration.

#### Garde-fous de la migration finale

Avant toute écriture, le lot devra être figé et contrôlé avec les règles suivantes :

- identité OSM exacte et unique (`osm_type + osm_id`) ; aucune correspondance par nom seul ou proximité de coordonnées ;
- absence de doublon avec la production, contrôlée par identité OSM exacte ;
- catégorie existante et conforme à la taxonomie UPK ; pas de catégorie synthétique ou de conversion silencieuse ;
- source, version, licence ODbL et attribution conservées dans `place_sources` ;
- provenance documentaire et niveau de preuve conservés dans `metadata` sans exposer de coordonnées sensibles dans les rapports publics ;
- les cas historiques, les noms similaires non résolus et les candidats sans preuve indépendante restent en attente et ne sont pas publiés comme établissements validés ;
- aucune mise à jour destructive d'une fiche existante, aucun remplacement de coordonnées et aucun écrasement d'enrichissement manuel ;
- bilan avant/après et contrôle des lignes réellement écrites dans `data_import_runs`.

**État de cette passe :** audit du schéma et des scripts effectué en lecture seule. La migration n'est pas encore exécutée : le lot final des identités exactes et des catégories n'est pas constitué. Aucune écriture D1, aucun changement de seed, de règle métier ou de déploiement n'a été effectué.


### Treizième passe — recul historique 2020 et pré-contrôle des identités en D1 (17 décembre 2026)

#### Corroboration historique supplémentaire dans l'annuaire officiel 2020

L'annuaire des statistiques sanitaires 2020, élaboré par la Direction des Statistiques du ministère et autorisé à la publication par l'INS le 18 mars 2022, contient un tableau nominatif des sites prescripteurs ARV. Pour le district sanitaire de Diffa, il cite explicitement :

- **CSI N'Gagam** ;
- **CSI N'Garwa** ;
- **CSI Gueskerou**.

La présence de ces trois noms dans l'annuaire 2020, puis dans les annuaires 2023 et 2025 déjà examinés, renforce la continuité documentaire de leur existence et de leur déclaration sanitaire sur plusieurs millésimes. Les nombres figurant dans ce tableau concernent les personnes sous traitement ARV ; ils ne mesurent pas l'activité totale du CSI et ne prouvent pas à eux seuls son fonctionnement actuel. La graphie N'Garwa ne permet toujours pas de conclure que le candidat OSM nommé Ngaroua est le même établissement.

**Source primaire :** INS / Ministère de la Santé publique, *Annuaire des statistiques sanitaires Niger 2020*, tableau des sites prescripteurs ARV, pages imprimées autour de 190 ; autorisation INS datée du 18 mars 2022 : https://www.stat-niger.org/wp-content/uploads/publication_sectorielle/annuaire/sante/MSPPAS_Annuaire_Statistiques_2020_V02032022.pdf

#### Pré-contrôle en lecture seule de la D1 de production

Une requête de contrôle par identité exacte a été exécutée sur la base D1 de production `upk`, en ciblant les identifiants OSM de la liste de candidats santé et éducation déjà documentée. La comparaison portait sur le couple `osm_type + osm_id` et le code pays Niger (`NE`).

- Résultat : **aucune ligne correspondante retournée** pour les identifiants de cette liste dans `places`.
- L'opération était strictement en lecture seule : **0 ligne écrite**.
- Ce résultat signifie uniquement que ces identifiants exacts n'ont pas été retrouvés dans la table `places` avec le filtre appliqué ; il ne constitue ni une validation des candidats ni une autorisation de les publier.
- Le lot final devra encore être vérifié sur les identités OSM, la taxonomie/catégorie existante, les champs obligatoires, les doublons et les règles de statut avant toute insertion.

**Décision :** ne pas lancer l'importeur complet Geofabrik. La préparation de migration doit rester sélective, non destructive et limitée aux candidats effectivement validés. Les fiches qui ne disposent que d'une preuve historique, d'une ressemblance de nom ou d'un indice heuristique resteront en attente.

**État :** revue documentaire et pré-contrôle D1 poursuivis ; aucune insertion, mise à jour ou suppression D1 ; aucun changement de seed, de taxonomie ou de règle métier ; aucun déploiement.


### Quatorzième passe — compatibilité avec la taxonomie de production (17 décembre 2026)

La taxonomie de la base D1 de production a été consultée en lecture seule. Elle contient 80 catégories, organisées sous des rubriques parentes. Les catégories directement pertinentes pour les familles examinées existent déjà :

| Famille de candidats | Catégorie UPK existante | Limite d'affectation |
|---|---|---|
| CSI | `centre-sante-integre` | À utiliser uniquement pour une structure officiellement identifiée comme CSI ; pas pour un tag santé générique. |
| Hôpital | `hopital` | Ne pas attribuer à un ancien site hospitalier dont l'usage/statut a changé. |
| Clinique / cabinet médical / laboratoire / maternité | `clinique`, `cabinet-medical`, `laboratoire-analyses`, `maternite` | Catégories distinctes à respecter ; un service ou bâtiment ne devient pas automatiquement un établissement autonome. |
| École / université / centre de formation | `etablissement-scolaire` ou `ecole`, `universite-institut`, `centre-formation` | Choisir selon la nature institutionnelle prouvée ; ne pas traiter une résidence ou un bâtiment de campus comme une école. |
| Agent / point de transfert d'argent | `transfert-argent` ou `guichet` | Ne pas promouvoir un agent mobile money sur le seul tag OSM ou sur une présélection heuristique. |

Aucune catégorie spécifique « case de santé » n'a été repérée dans la taxonomie consultée. Il ne faut donc pas convertir silencieusement une case de santé en CSI ou en clinique. Ces cas doivent rester en attente d'une décision de taxonomie existante ou d'une évolution explicitement décidée séparément ; cette revue ne crée ni catégorie ni règle métier.

#### Conséquence pour le lot de migration

Le contrôle documentaire a établi plusieurs noms d'établissements, mais le rapprochement exact entre chaque identité OSM et une fiche officielle n'est pas encore achevé. Le pré-contrôle D1 n'a trouvé aucune des identités OSM candidates interrogées dans `places`, mais l'absence de doublon ne vaut pas validation.

**Lot actuellement migrable comme établissement validé : zéro.** Cette conclusion est volontairement stricte : aucune fiche ne doit être importée comme validée tant que l'identité OSM, la catégorie et la provenance ne sont pas simultanément contrôlées. Les candidats documentés restent dans le dossier de revue et pourront être réévalués sans perdre leur traçabilité.

**État :** taxonomie lue sans écriture ; aucune catégorie créée ou modifiée ; aucune insertion ou mise à jour D1 ; aucun changement de seed, de règle métier ou déploiement.


### Quinzième passe — contrôle nominatif 2025 et état du rapprochement OSM (17 décembre 2026)

#### Le tableau nominatif 2025 est plus riche que les extraits précédemment exploités

La consultation du tableau nominatif des sites prescripteurs de l'Annuaire sanitaire 2025 (chapitre 5.4.3, PDF autour de la page 185) confirme les entrées suivantes dans le district de Diffa :

- CSI Dewa ;
- CSI Gueskérou ;
- CSI Mamari Forage ;
- CSI N'Garwa ;
- CSI N'Gagam.

Le même tableau nomme aussi **CSI Bilabrim** dans le district de N'Guigmi. Cette dernière entrée est importante pour la revue du candidat HOT « CSI Bilabrim/Bilabrine » : la graphie officielle 2025 est « Bilabrim ». Elle confirme un site sanitaire nommé Bilabrim dans le district, mais ne prouve pas que l'objet HOT/OSM étiqueté Bilabrine ou Bilabrim est le bon objet, ni que les deux graphies désignent le même lieu.

Le tableau donne des volumes de patients pour une composante spécifique des soins/traitements (notamment le suivi ARV selon le tableau) ; ces valeurs ne doivent pas être interprétées comme le volume total d'activité du CSI. La présence nominative dans le tableau constitue une corroboration administrative récente du site, pas un contrôle de géométrie OSM.

**Source primaire :** INS / Ministère de la Santé et de l'Hygiène publique, *Annuaire des statistiques sanitaires 2025*, édition 2026, tableau 5.4.3, page PDF autour de 185 : https://stat-niger.org/wp-content/uploads/annuaire_bulletin/annuaire/ministere_sante/Annuaire_Statistiques_Sanitaire_2025.pdf

#### Contrôle d'identité OSM : résultat et limite technique

Le contrôle d'identité demandé consiste à ouvrir la fiche de chaque objet OSM exact, récupérer ses tags et sa version, contrôler sa nature (node/way), puis confronter son nom, son type et son rattachement administratif aux sources officielles. Pour un `way`, il faut aussi vérifier qu'il s'agit bien de l'emprise de l'établissement et non d'un bâtiment ou d'un élément voisin.

Dans cette session, les points d'accès directs à l'API OSM pour les identifiants individuels n'ont pas pu être récupérés par les outils disponibles (réponses d'accès non disponibles). Les recherches indexées par identifiant n'ont pas fourni de fiche OSM exploitable. En conséquence :

- aucun tag OSM, aucune géométrie et aucune version d'objet n'est déclarée contrôlée dans cette passe ;
- aucun candidat n'est promu au statut « identité OSM confirmée » ;
- les correspondances documentaires de Dewa, Gueskérou, Mamari Forage, N'Garwa, N'Gagam et Bilabrim restent des correspondances de nom/type au niveau de la source officielle seulement ;
- les rapprochements Ngaroua/N'Garwa et Bilabrine/Bilabrim restent non résolus ;
- l'absence de données API ne doit pas être interprétée comme une absence de l'objet dans OSM.

Les pages publiques OSM correspondantes restent les points de contrôle manuels/techniques à reprendre lorsque l'API est accessible :
- https://www.openstreetmap.org/way/789897748
- https://www.openstreetmap.org/way/789897746
- https://www.openstreetmap.org/node/13310635442
- https://www.openstreetmap.org/node/13310638080
- https://www.openstreetmap.org/node/10923495098
- https://www.openstreetmap.org/node/10210162431
- https://www.openstreetmap.org/way/602566166
- https://www.openstreetmap.org/node/10963211294
- https://www.openstreetmap.org/node/5481567800

Ces URL sont des références de consultation, pas une preuve que les fiches ont été ouvertes ou validées pendant cette passe.

#### État du contrôle à la fin de cette passe

| Niveau de contrôle | Résultat |
|---|---|
| Existence nominative de certains CSI dans les annuaires officiels 2020–2025 | Corroborée pour plusieurs sites, dont les cinq entrées de Diffa listées ci-dessus et Bilabrim |
| Catégorie UPK correspondante | Présente pour CSI (`centre-sante-integre`) |
| Absence de correspondance exacte dans `places` pour les identifiants candidats interrogés | Vérifiée en lecture seule lors de la passe précédente |
| Tags, version, géométrie et identité spatiale OSM | Non contrôlés dans cette session |
| Identité OSM validée pour migration | Aucune à ce stade |

**Décision :** ne pas migrer ces fiches comme établissements validés tant que les objets OSM exacts ne sont pas lus et rapprochés de la source nominative. La documentation officielle renforce les dossiers, mais ne remplace pas le contrôle de l'objet cartographique.

**État :** recherche et documentation seulement ; aucune écriture D1 ; aucune modification de seeds, de taxonomie ou de règles métier ; aucun déploiement.


### Seizième passe — vérification d'objets OSM via pages cartographiques indexées (17 décembre 2026)

#### Méthode et niveau de preuve

Les pages Mapcarta consultées indiquent explicitement qu'elles sont fondées notamment sur OpenStreetMap et affichent l'identifiant OSM, le type d'objet et les tags cartographiques. Elles permettent un contrôle secondaire de la correspondance identifiant/libellé et de certains tags, mais ne remplacent pas une lecture directe de l'API OSM ni une inspection de l'historique/version de l'objet. Les coordonnées des établissements ne sont volontairement pas reproduites dans ce rapport.

#### Objets pour lesquels l'identifiant exact et le libellé OSM sont retrouvés

| Identité OSM candidate | Libellé affiché par la page indexée | Tags/forme publiés par l'index | Résultat |
|---|---|---|---|
| `node/10210162431` | CSI de Téra | `healthcare=yes` | Correspondance de nom et identifiant retrouvée. La source officielle ONEP 2025 décrit le CSI urbain de Téra. Le contrôle direct API et la version OSM restent à faire. |
| `way/602566166` | CSI Yantala | `healthcare=yes` | Correspondance de nom et identifiant retrouvée ; nature `way` connue, géométrie non inspectée. |
| `node/10963211294` | CSI gamkaley | `healthcare=yes` | Correspondance de nom et identifiant retrouvée ; graphie OSM « gamkaley » à conserver comme alias éventuel, sans normalisation destructive. |
| `node/5481567800` | Centre de Santé Intégré de Lazaret / CSI Lazaret | `healthcare=yes` | Correspondance de nom et identifiant retrouvée. |
| `node/10923495098` | CSI de Tillia | `healthcare=yes` | Correspondance de nom et identifiant retrouvée ; HeRAMS 2023 dénombre des CSI au niveau du district de Tillia, mais ne relie pas ce nombre à cet objet individuel. |
| `node/13310638080` | CSI Bambeye | `healthcare=yes` | Correspondance de nom et identifiant retrouvée ; le tableau officiel 2025 nomme CSI Bambeye. |
| `node/13310635442` | CSI Mamari Forage | `healthcare=yes` | Correspondance de nom et identifiant retrouvée ; le tableau officiel 2025 nomme CSI Mamari Forage. |
| `node/13310657329` | CSI de Mafari | `healthcare=yes` | Correspondance de nom et identifiant retrouvée, mais aucune source officielle nominative individuelle n'a encore été retrouvée dans la revue ; ne pas promouvoir comme validé. |
| `node/2507127859` | CSI de Samo | `healthcare=yes` | Correspondance de nom et identifiant retrouvée, mais aucune source officielle nominative individuelle n'a encore été retrouvée dans la revue ; ne pas promouvoir comme validé. |
| `way/932515300` | CSI baram dewi | `building=yes`, `healthcare=yes` | L'index décrit explicitement un bâtiment, pas nécessairement l'emprise de l'établissement complet. Identité à examiner sur l'API et avec une source officielle nominative ; ne pas valider sur le seul nom. |
| `way/789897745` | CSI Kindedji | `healthcare=yes` | Correspondance de nom et identifiant retrouvée, mais aucune source officielle nominative individuelle n'a encore été retrouvée dans la revue ; ne pas promouvoir comme validé. |

Pages secondaires de consultation :
- https://mapcarta.com/N10210162431
- https://mapcarta.com/W602566166
- https://mapcarta.com/N10963211294
- https://mapcarta.com/N5481567800
- https://mapcarta.com/N10923495098
- https://mapcarta.com/N13310638080
- https://mapcarta.com/N13310635442
- https://mapcarta.com/N13310657329
- https://mapcarta.com/N2507127859
- https://mapcarta.com/W932515300
- https://mapcarta.com/W789897745

#### Ambiguïté N'Garwa / Ngaroua

L'objet `way/789897749` est indexé sous le libellé **CSI Ngaroua**, avec `healthcare=yes`. Il s'agit d'un objet distinct de `way/789897745` (CSI Kindedji) et ne doit pas être confondu avec l'identifiant candidat Dewa ou N'Gagam. La source officielle sanitaire nomme **CSI N'Garwa** dans le district de Diffa. La similitude phonétique/orthographique ne suffit pas à établir que « Ngaroua » et « N'Garwa » désignent le même établissement. Le rapprochement reste donc **non résolu** ; aucune fusion ni alias n'est créé.

Page secondaire : https://mapcarta.com/W789897749

#### Contrôle des identifiants Dewa et N'Gagam

Les recherches indexées ont fait apparaître une page de parcelle nommée « Centre de saté integré » (way/384081475), dont la page indique seulement que CSI Dewa et CSI N'gagam se trouvent à proximité. Cette page n'est pas l'objet de l'un ou l'autre CSI et ne doit surtout pas leur être attribuée. Les pages directes correspondant aux identifiants candidats `way/789897748` et `way/789897746` n'ont pas pu être récupérées par les moyens disponibles. Leur identité reste non contrôlée.

#### Décision après cette passe

- Les onze objets du tableau ont désormais une correspondance secondaire identifiant/libellé publiée, mais cela ne vaut pas validation complète d'identité administrative.
- Les objets Bambeye et Mamari Forage ont en plus une corroboration nominative officielle 2025 ; Téra et Yantala disposent d'une corroboration officielle indépendante de leur nom/structure ; Lazaret et Gamkaley disposent de corroborations documentaires antérieures déjà détaillées dans les passes précédentes.
- Mafari, Samo et Kindedji restent sans corroboration nominative officielle individuelle dans le dossier actuel.
- Baram Dewi est un bâtiment `building=yes` ; il ne peut être assimilé sans autre contrôle à une fiche établissement autonome.
- Dewa et N'Gagam restent non contrôlés au niveau de leurs identifiants OSM candidats.
- Aucun de ces objets n'est déclaré « identité OSM entièrement validée » : la lecture directe de l'API, la version/historique, les tags complets, la géométrie des ways et le rattachement administratif restent nécessaires.

**État :** enrichissement documentaire uniquement ; aucune écriture D1, aucune création d'alias, aucune modification de taxonomie, seed ou règle métier, aucun déploiement.


### Dix-septième passe — contrôle secondaire des objets OSM éducation (17 décembre 2026)

Les pages cartographiques indexées consultées permettent de relier plusieurs identifiants de la présélection éducation à un libellé et à une nature d'objet OSM. Elles restent des vues secondaires dérivées d'OSM ; elles ne constituent ni une inspection directe de l'API ni une preuve de reconnaissance administrative de l'établissement.

| Identité OSM candidate | Libellé indexé | Type/tag indexé | Conclusion |
|---|---|---|---|
| `way/38846044` | Lycée Issa Korombé | `building=school` | Correspondance identifiant/libellé retrouvée ; l'objet est un bâtiment scolaire, pas nécessairement l'ensemble de l'établissement. |
| `way/493400749` | Centre de Formation Professionnelle et Technique | `building=school` | Correspondance identifiant/libellé retrouvée ; catégorie « bâtiment scolaire » confirmée, statut institutionnel et activité à corroborer. |
| `way/387385407` | CSP/HIKIMA | `building=school` | Correspondance identifiant/libellé retrouvée ; bâtiment scolaire dans le secteur Zaria II à Maradi. Le statut officiel de l'établissement reste à documenter. |
| `way/1091531382` | École Coranique | `building=school` | Correspondance identifiant/libellé retrouvée ; objet bâtiment scolaire à Guidan Roumdji. Pas de preuve que l'objet représente une institution autonome plutôt qu'un bâtiment. |
| `way/1091587611` | École Coranique | `building=school` | Même nom générique qu'un autre objet, mais identifiant distinct et emplacement différent. Ne pas fusionner les deux objets ; chacun nécessite une preuve institutionnelle propre. |
| `way/330629717` | Cité Universitaire | `building=university` | Le libellé et le tag décrivent un bâtiment universitaire/résidence, proche de l'Université Djibo Hamani. Ne pas le compter comme une université ou un établissement d'enseignement autonome. |

Pages secondaires :
- https://mapcarta.com/W38846044
- https://mapcarta.com/W493400749
- https://mapcarta.com/W387385407
- https://mapcarta.com/W1091531382
- https://mapcarta.com/W1091587611
- https://mapcarta.com/W330629717

Les recherches par identifiant pour `way/503796364`, `way/300680052` et `way/300680050` n'ont pas retourné de fiche OSM exploitable. Ces identifiants restent non contrôlés ; aucune conclusion sur leur existence ou leur absence d'OSM n'est permise.

#### Conséquence pour la migration éducation

Le contrôle confirme des objets cartographiques de type bâtiment scolaire pour plusieurs candidats, mais la plupart ne prouvent pas l'existence d'une institution autonome. La catégorie UPK ne doit être affectée qu'après avoir distingué établissement, bâtiment, résidence universitaire et composante de campus. Le candidat « Cité Universitaire » reste exclu du lot institutionnel. Les deux écoles coraniques doivent rester deux objets séparés en attente de vérification administrative. Aucun candidat éducation n'est promu au statut d'établissement validé sur la seule base de ces pages.

**État :** revue d'identité secondaire uniquement ; aucune écriture D1, aucune fusion, aucun alias créé, aucune modification de taxonomie, seed ou règle métier, aucun déploiement.


### Dix-huitième passe — contrôle d'identité dans l'export HOT brut (17 décembre 2026)

#### Source effectivement inspectée

L'archive GitHub Actions HOT précédemment conservée a été récupérée et inspectée localement. Le manifeste confirme :
- export HOT Niger, item daté du 1er décembre 2026 ;
- quatre couches prioritaires : santé, éducation, services financiers, lieux habités ;
- licence ODbL 1.0 ;
- intégrité ZIP vérifiée ;
- portée déclarée : revue hors ligne en lecture seule ;
- aucune lecture ni écriture D1 pendant cette acquisition.

Archive d'audit : `upk-hot-ner-priority-geojson-and-audit.zip`
SHA-256 global précédemment enregistré : `921ea70ca48dc2e688c80a620d6fc857f0fc605e6c50a3e2357d2f6337ecf4e7`.
Les GeoJSON de chaque couche ont été inspectés pour vérifier directement, dans le snapshot HOT, l'identifiant OSM, le nom, les tags exportés et les codes administratifs. C'est une preuve de présence dans le snapshot au 01-12-2026, pas une lecture de l'état OSM en temps réel au 17-12-2026.

#### Santé — identités retrouvées dans le GeoJSON HOT

| Identité | Nom dans HOT | Tags principaux | Admin HOT | Statut documentaire |
|---|---|---|---|---|
| `node/10210162431` | CSI de Téra | `healthcare=yes` | Tillabéri / Téra / Téra | Identité snapshot confirmée ; nom corroboré par source officielle |
| `way/602566166` | CSI Yantala | `healthcare=yes` | Niamey / Ville de Niamey / Niamey I | Identité snapshot confirmée ; nom corroboré par source officielle |
| `node/10963211294` | CSI gamkaley | `healthcare=yes` | Niamey / Ville de Niamey / Niamey III | Identité snapshot confirmée ; graphie conservée telle que publiée |
| `node/5481567800` | Centre de Santé Intégré de Lazaret | `healthcare=yes`, spécialité `general` | Niamey / Ville de Niamey / Niamey II | Identité snapshot confirmée ; nom corroboré par sources antérieures |
| `node/10923495098` | CSI de Tillia | `healthcare=yes` | Tahoua / Tillia / Tillia | Identité snapshot confirmée ; preuve institutionnelle historique/indirecte, activité actuelle non établie |
| `node/13310638080` | CSI Bambeye | `healthcare=yes` | Tahoua / Tahoua / Bambeye | Identité snapshot confirmée ; nom corroboré par annuaire sanitaire officiel 2025 |
| `node/13310635442` | CSI Mamari Forage | `healthcare=yes` | Diffa / Diffa / Diffa | Identité snapshot confirmée ; nom corroboré par annuaire sanitaire officiel 2025 |
| `node/2507127859` | CSI de Samo | `healthcare=yes`, source HOT `survey` | Tahoua / Tahoua / Kalfou | Identité snapshot confirmée ; source nominative administrative indépendante manquante |
| `node/13310657329` | CSI de Mafari | `healthcare=yes` | Tahoua / Tahoua / Bambeye | Identité snapshot confirmée ; source nominative administrative indépendante manquante |
| `way/789897745` | CSI Kindedji | `healthcare=yes` | Diffa / Diffa / Gueskérou | Identité snapshot confirmée ; source nominative administrative indépendante manquante |
| `way/932515300` | CSI baram dewi | `building=yes`, `healthcare=yes` | Diffa / N'Guigmi / N'Guigmi | Identité snapshot confirmée ; objet cartographié comme bâtiment, statut d'établissement autonome non prouvé |
| `way/789897748` | CSI Dewa | `building=yes`, `healthcare=yes` | Diffa / Diffa / Gueskérou | Identité snapshot confirmée ; nom corroboré par annuaires sanitaires officiels 2023 et 2025 |
| `way/789897746` | CSI N'gagam | `building=yes`, `healthcare=yes` | Diffa / Diffa / Gueskérou | Identité snapshot confirmée ; nom corroboré par annuaires sanitaires officiels 2020 et 2025 |
| `way/789897749` | CSI Ngaroua | `healthcare=yes` | Diffa / Diffa / Gueskérou | Identité snapshot confirmée ; rapprochement avec CSI N'Garwa non démontré |

Les codes administratifs exportés dans le GeoJSON sont conservés dans le dossier technique ; aucune coordonnée sensible n'est reproduite ici.

#### Éducation — identités retrouvées dans le GeoJSON HOT

Les neuf objets de la présélection sont présents dans la couche éducation avec les identifiants exacts :
- `way/493400749` — Centre de Formation Professionnelle et Technique, `building=school`, Niamey III.
- `way/38846044` — Lycée Issa Korombé, `building=school`, Niamey I.
- `way/387385407` — CSP/HIKIMA, `building=school`, Maradi II.
- `way/1091531382` — École Coranique, `building=school`, Guidan Sori.
- `way/1091587611` — École Coranique, `building=school`, Guidan Roumdji. Identifiant distinct du précédent.
- `way/503796364` — Ecole centre, `building=school`, Koona.
- `way/300680052` et `way/300680050` — Escola Mista, deux identifiants distincts, `building=school`, Magaria ; source du tag indiquée `bing`.
- `way/330629717` — Cité Universitaire, `building=university`, Tahoua II ; bâtiment/résidence, pas établissement autonome démontré.

La présence dans le snapshot confirme l'identité cartographique et le contexte administratif exporté, mais ne prouve pas à elle seule l'agrément, l'ouverture ou l'autonomie institutionnelle. Aucun des deux objets Escola Mista n'est fusionné.

#### Services financiers — les trois objets hors du référentiel candidat UPK

Les trois identités HOT non présentes dans le fichier des 436 correspondances avec les candidats UPK sont :
- `node/10963985974` — sans nom, `amenity=mobile_money_agent` ;
- `node/10997085732` — Kiosque Airtel, `amenity=mobile_money_agent` ;
- `node/11170207155` — Falla-Phone, `amenity=mobile_money_agent`.

Ces trois objets sont explicitement des agents de monnaie mobile dans le snapshot HOT. Ils ne sont pas des banques ni des établissements de paiement agréés. La liste de la Commission Bancaire UMOA mise à jour au 29 juin 2026 recense les établissements de paiement et de monnaie électronique au Niger, mais ne constitue pas un registre nominatif de chaque agent local. Ces trois objets restent donc hors promotion institutionnelle et en attente de preuve locale d'activité et de réseau.

Source réglementaire : https://www.cb-umoa.org/sites/default/files/Liste%20EP%20ET%20EME%20Niger_2026.pdf

#### Portée du rapprochement exact

Le manifeste d'audit de cette archive récapitule :
- santé : 762 objets HOT uniques, 653 correspondances exactes avec les candidats UPK et 109 objets HOT non présents dans les candidats ;
- éducation : 3 452 objets HOT uniques, 2 762 correspondances exactes et 690 objets HOT non présents dans les candidats ;
- services financiers : 439 objets HOT uniques, 436 correspondances exactes et 3 objets HOT non présents dans les candidats ;
- aucune identité OSM dupliquée dans les couches ;
- méthode : type OSM + identifiant OSM uniquement, sans appariement par nom ou coordonnées ;
- zéro lecture D1 et zéro écriture D1 pendant cet audit.

#### Décision de contrôle

- Le contrôle d'identité **dans le snapshot HOT du 01-12-2026** est désormais réalisé pour les objets listés ci-dessus : leurs identifiants, noms exportés, tags et codes administratifs ont été inspectés dans les GeoJSON bruts.
- Cela ne vaut pas validation de l'état OSM courant, ni preuve de statut actif, d'autorisation administrative ou d'autonomie d'un établissement.
- Les candidats santé avec corroboration officielle nominative sont distingués des candidats uniquement cartographiés.
- Les bâtiments scolaires ne sont pas assimilés automatiquement à des établissements autonomes.
- Les trois agents de monnaie mobile restent en attente et ne sont pas promus en institution financière.
- La migration D1 n'est pas déclenchée à cette étape : le lot doit encore être filtré par les règles de catégorie UPK, les preuves officielles individuelles, les statuts de publication et la vérification anti-doublon production la plus récente.

**Aucune écriture D1, aucun seed modifié, aucune règle métier modifiée, aucun déploiement.**


### Dix-neuvième passe — contrôle exact de non-duplication D1 (17 décembre 2026)

Une requête strictement en lecture seule a comparé les 26 identités OSM examinées dans les passes précédentes avec la production D1 `upk`, par égalité exacte de `osm_type` + `osm_id` :
- 14 objets santé ;
- 9 objets éducation ;
- 3 agents de monnaie mobile.

Résultat : 26 lignes candidates, 26 identités absentes de `places` en production au moment du contrôle ; aucune ligne correspondante retournée. La requête a lu 26 lignes candidates, écrit 0 ligne. Cela confirme l'absence de doublon exact dans `places` pour ce périmètre et à cet instant, sans prouver qu'un candidat est admissible à l'import.

Le contrôle devra être relancé immédiatement avant toute insertion : l'état de production peut évoluer entre-temps. Il ne remplace pas la vérification des doublons par alias, nom ou adresse ni la validation métier. Aucun insert, update, alias, source ou import run n'a été créé.


### Vingtième passe — arbitrage réglementaire finance, catégories D1 et preuves éducation (17 décembre 2026)

#### Relecture des trois objets financiers dans le GeoJSON brut

Les trois objets HOT de la couche `financial_services` sont bien :
- `node/10963985974` : `amenity=mobile_money_agent`, sans nom, sans opérateur, sans réseau et sans source renseignée ; admin exporté : Niamey IV.
- `node/10997085732` : nom « Kiosque Airtel », `amenity=mobile_money_agent`, mais opérateur et réseau non renseignés ; admin : Niamey III.
- `node/11170207155` : nom « Falla-Phone », `amenity=mobile_money_agent`, mais opérateur et réseau non renseignés ; admin : Niamey II.

Les attributs ne permettent donc pas de conclure que les deux derniers sont des agents officiellement mandatés par Airtel ou Falla-Phone. Le libellé « Kiosque Airtel » est seulement le nom OSM ; il n'établit pas à lui seul une relation contractuelle ou une autorisation. Le premier objet est entièrement anonyme.

La liste officielle de la Commission Bancaire du 29 juin 2026 recense au Niger cinq établissements de paiement (AL-IZZA, AMANA, BNIF AFUWA, NITA et iFUTUR) et un établissement de monnaie électronique (Airtel Money Niger). Elle ne constitue pas un répertoire des agents de distribution locaux. En conséquence, ces trois objets ne doivent pas être classés comme banque, établissement de paiement ou établissement de monnaie électronique. Ils restent **points de service présumés**, en attente d'une confirmation locale de l'exploitant, du réseau et de l'activité. Référence : https://www.cb-umoa.org/sites/default/files/Liste%20EP%20ET%20EME%20Niger_2026.pdf

#### Catégories réellement présentes dans D1

Une lecture seule de la table `categories` confirme les catégories existantes :
- Santé : `centre-sante-integre`, `hopital`, `clinique`, `cabinet-medical`, `laboratoire-analyses`, `maternite`.
- Éducation : `etablissement-scolaire` / `ecole`, `centre-formation`, `universite-institut`.
- Finance : `guichet`, `transfert-argent`.

Les identifiants techniques constatés sont notamment `cat-centre-sante-integre`, `cat-ecole`, `cat-centre-formation`, `cat-universite`, `cat-guichet` et `cat-transfert-argent`. Aucun changement de taxonomie n'a été effectué.

Règle de correspondance proposée pour le lot, sans exécution :
- un CSI nominativement et administrativement corroboré peut relever de `centre-sante-integre` ;
- un lycée, une école ou une institution reconnue peut relever de `etablissement-scolaire` / `ecole` ;
- un centre EFTP reconnu peut relever de `centre-formation` ;
- un campus ou bâtiment de résidence n'est pas une université autonome ;
- un agent de monnaie mobile ne peut relever au mieux que de `guichet`, et uniquement après preuve qu'il s'agit d'un point de service actif et attribuable à un réseau ; ne jamais le classer comme établissement financier agréé ;
- `transfert-argent` est réservé à un établissement ou service de transfert identifié, pas automatiquement à un point mobile money.

#### Nouveaux éléments officiels pour les candidats éducation

1. **Lycée Issa Korombé — `way/38846044`**
   - Le ministère de l'Éducation nationale rapporte une visite ministérielle au Lycée Issa Korombé le 15 septembre 2026, dans le cadre de la préparation de la rentrée 2026-2027.
   - Cela corrobore l'existence et l'activité institutionnelle récente du lycée.
   - Le GeoJSON HOT décrit cependant l'objet OSM comme `building=school`. Le lien entre l'emprise de ce bâtiment et l'ensemble du lycée reste à vérifier avant insertion comme établissement autonome.
   - Source : https://info.education.gouv.ne/2026/09/15/preparatifs-de-la-rentree-scolaire-2026-2027-la-ministre-dr-elisabeth-sherif-lance-lacheminement-des-fournitures-et-manuels-scolaires/

2. **Centre de Formation Professionnelle et Technique — `way/493400749`**
   - Le répertoire officiel MEFTP distingue les établissements CFPT et publie pour Niamey deux établissements nommés « CFPT AMA Niamey ville » et « CFPT Kouara Tegui Niamey ville ».
   - Le candidat OSM porte seulement le nom générique « Centre de Formation Professionnelle et Technique » et se trouve à Niamey III ; il ne correspond pas de manière nominative à l'un des deux établissements listés.
   - Le candidat reste en attente d'une identification nominative (AMA, Kouara Tegui ou autre établissement) ; ne pas lui attribuer arbitrairement l'un de ces noms.
   - Source : https://meftp.gouv.ne/etablissements/cfpt-region-etablissements.php?id=5%3FidTypeEtablissement%3D5

3. **CSP/HIKIMA — `way/387385407`**
   - La liste officielle MEFTP des écoles et instituts privés de Maradi consultée ne fait pas apparaître le nom « CSP/HIKIMA » dans les résultats indexés disponibles.
   - L'absence dans cette page ne prouve pas l'absence d'agrément : le périmètre de la liste peut être limité au secteur EFTP et ne couvre pas nécessairement les établissements scolaires généraux.
   - Le candidat reste en attente d'une source du ministère compétent pour le type exact d'établissement.
   - Source de consultation : https://meftp.gouv.ne/etablissements/ecoles-%26-instituts-region-etablissements.php?id=4%3FidTypeEtablissement%3D1

4. **Écoles coraniques — `way/1091531382` et `way/1091587611`**
   - L'annuaire officiel 2024-2025 de l'éducation nationale documente le système scolaire et ses établissements ; les documents officiels distinguent aussi les écoles coraniques rénovées (ECR).
   - Les deux objets HOT sont deux bâtiments distincts dans deux localités administratives distinctes. Le nom générique « École Coranique » ne prouve ni leur statut d'ECR, ni leur reconnaissance, ni leur fonctionnement.
   - Les deux objets restent séparés et en attente d'une preuve nominative/administrative propre à chacun.
   - Source contextuelle : https://info.education.gouv.ne/wp-content/uploads/2026/09/MEN-2025Annuaire_MENAPL_2024_2025_version_finale_valide.pdf

5. **Escola Mista — `way/300680052` et `way/300680050` ; Ecole centre — `way/503796364`**
   - Les trois objets ont seulement `building=school` et des noms génériques dans HOT ; les deux « Escola Mista » ont en plus `source=bing`.
   - Aucune preuve administrative nominative indépendante n'a été identifiée dans cette passe. Maintien en attente ; aucune fusion et aucun alias.

6. **Cité Universitaire — `way/330629717`**
   - Le GeoJSON HOT porte `building=university` et le nom « Cité Universitaire ».
   - Cela décrit un bâtiment ou une résidence universitaire, pas une université/institut autonome. Exclusion du lot des établissements institutionnels.

#### Statut du lot après cette passe

- Santé : les identités sont présentes dans le snapshot ; la corroboration officielle varie selon les établissements. Les CSI Dewa, N'Gagam, Mamari Forage, Bambeye et d'autres ont des sources nominatives officielles ; Samo, Mafari, Kindedji et Baram Dewi demeurent sans preuve administrative individuelle suffisante. Tillia conserve un statut documentaire historique/indirect.
- Éducation : seul le Lycée Issa Korombé bénéficie ici d'une preuve institutionnelle récente forte, mais la relation exacte bâtiment/établissement doit être établie. Les autres objets restent en attente de preuve nominative ou d'identification institutionnelle.
- Finance : aucun des trois agents n'est promu. « Kiosque Airtel » et « Falla-Phone » restent des noms de carte sans validation de l'exploitant.
- D1 : catégories compatibles confirmées en lecture seule ; le pré-contrôle exact des 26 identités n'a trouvé aucun doublon dans `places`. Refaire ce contrôle juste avant toute insertion.
- Aucune migration, aucune écriture, aucun alias, aucun seed, aucune règle métier, aucune publication ou déploiement n'a été modifié.


### Vingt-et-unième passe — corroboration supplémentaire de Hikima (17 décembre 2026)

Une recherche nominative ciblée a retrouvé deux comptes rendus de la rentrée scolaire 2024-2025 dans la région de Maradi :
- L'Agence Nigérienne de Presse (ANP), le 28 octobre 2024, cite le « CES Hikima » parmi les établissements visités par le gouverneur de Maradi lors de la reprise des cours.
- Le journal public Le Sahel rapporte la même visite et cite également le « CES Hikima ».

Sources :
- ANP, 28 octobre 2024 : https://anp.ne/99-447-eleves-et-19-000-enseignants-de-la-region-de-maradi-reprennent-le-chemin-de-lecole/
- Le Sahel, rentrée scolaire 2024-2025 : https://www.lesahel.org/rentree-scolaire-2024-2025-eleves-et-enseignants-reprennent-le-chemin-de-lecole-sur-toute-letendue-du-territoire-national/

**Décision pour `way/387385407` — CSP/HIKIMA :**
- L'existence d'un établissement nommé Hikima à Maradi et son activité scolaire en 2024-2025 sont corroborées par deux sources publiques.
- Les sources consultées le désignent comme « CES Hikima », tandis que le snapshot HOT porte « CSP/HIKIMA ».
- Cette différence peut correspondre à une variation de désignation, à une erreur de tag ou à deux entités distinctes ; elle n'est pas résolue par les sources disponibles.
- Le GeoJSON HOT décrit l'objet comme `building=school`. La relation spatiale entre ce bâtiment et le CES Hikima, ainsi que la désignation institutionnelle exacte, restent à établir.

**Statut :** existence d'un établissement Hikima corroborée ; identité bâtiment/établissement et catégorie institutionnelle encore en revue manuelle. Ne pas importer comme établissement validé sur cette seule preuve.

Cette passe ne modifie aucune conclusion sur les autres candidats. Aucune écriture D1, aucun changement de seed, de taxonomie ou de règle métier, aucune publication ni aucun déploiement.


### Vingt-deuxième passe — distinction nominative N'Garwa / Ngaroua (17 décembre 2026)

La recherche dans l'Annuaire statistique sanitaire 2023 (tableau des sites prescripteurs ARV, page imprimée 146 / PDF autour de la page 174) confirme explicitement les noms **CSI N'Garwa**, **CSI Gueskerou** et **CSI Déwa** dans le district de Diffa. La source est institutionnelle et nominative, mais son tableau porte sur les sites déclarants/prescripteurs ARV ; il ne valide pas une géométrie OSM.

Source : https://snis.ne/wp-content/uploads/2024/10/Annuaire_2023_V17_09_2024.pdf

**Point de contrôle anti-fusion :**
- Le candidat HOT `way/789897749` est nommé « CSI Ngaroua » dans le snapshot du 1er décembre 2026.
- L'annuaire officiel écrit « CSI N'Garwa ».
- Aucune source trouvée ne démontre que « Ngaroua » et « N'Garwa » désignent la même structure.
- En conséquence, la preuve officielle de N'Garwa ne doit pas être transférée à l'objet Ngaroua. Aucune fusion, correction de nom ou création d'alias n'est autorisée sur cette base.
- Les objets CSI Dewa et CSI Gueskerou disposent d'une corroboration nominative distincte dans l'annuaire ; cela ne prouve toujours pas la correspondance spatiale de chaque objet HOT.

Les recherches exactes dans les résultats indexés de l'ANP et du SNIS pour CSI Samo, CSI Mafari, CSI Kindedji et CSI Baram Dewi n'ont pas fait apparaître de source nominative indépendante exploitable dans cette passe. Cette absence de résultat ne prouve pas l'inexistence de ces structures : elles restent non vérifiées.

**Décision :** conserver Ngaroua en revue manuelle, sans le rattacher à N'Garwa. Maintenir les quatre autres candidats sans preuve indépendante nominative. Aucune écriture D1, aucun changement de taxonomie, seed, règle métier ou déploiement.


### Vingt-troisième passe — confirmation actualisée des CSI du district de Diffa (17 décembre 2026)

La consultation directe de l'Annuaire des statistiques sanitaires 2025, tableau 134 (« Répartition des patients sous ARV dans les sites prescripteurs »), fournit une corroboration nominative plus récente que l'annuaire 2023. Le tableau cite explicitement, dans le district de Diffa, **CSI Dewa**, **CSI Gueskérou**, **CSI Mamari Forage**, **CSI N'Garwa** et **CSI N'Gagam**. Les données sont arrêtées au 31 décembre 2025.

Source officielle : https://stat-niger.org/wp-content/uploads/annuaire_bulletin/annuaire/ministere_sante/Annuaire_Statistiques_Sanitaire_2025.pdf (tableau 134, page imprimée 185).

**Interprétation et limites :**
- Cette source renforce l'attestation de l'existence et de l'activité déclarée en 2025 de ces cinq sites sanitaires nommés.
- Elle ne fournit pas de géométrie ni d'identifiant OSM et ne prouve donc pas que chaque objet HOT correspond spatialement au site officiel.
- Pour way/789897749 (« CSI Ngaroua »), la mention officielle de **CSI N'Garwa** ne constitue toujours pas une preuve d'identité. Maintenir la séparation Ngaroua / N'Garwa, sans fusion, alias ou correction automatique.
- Les correspondances potentielles de Dewa, Gueskérou, Mamari Forage et N'Gagam restent à rapprocher de la carte sanitaire/DHIS2 ou d'une confirmation du district, avant tout import.

**Décision :** actualiser le niveau de preuve documentaire des cinq noms, sans promouvoir automatiquement les objets OSM au statut « validé ». Aucun changement de catégorie, aucune écriture D1, aucun alias, aucune modification de seed ou de logique métier, aucune publication ni aucun déploiement.


### Vingt-quatrième passe — corroboration récente du CSI Mafari (17 décembre 2026)

Une source de programme sanitaire publiée par Askaan Santé le **16 mars 2026** rapporte une opération de dépistage de l'hypertension et du diabète dans six CSI du district sanitaire de Tahoua, et cite explicitement **Mafari** parmi les sites participants. Le texte indique également que le CSI Mafari a enregistré des cas dépistés lors de cette activité.

Source : https://askaan.org/2026/03/mobilisation-sociale-depistage-hypertension/ (publication du 16 mars 2026).

**Décision pour le candidat HOT node/13310657329 — CSI de Mafari :**
- L'existence récente d'un CSI nommé Mafari dans le district sanitaire de Tahoua est corroborée par cette source de programme, indépendante des cartes dérivées d'OSM.
- Le snapshot HOT place le candidat dans le secteur de Bambeye, ce qui est compatible avec la piste géographique de Mafari, mais la source consultée ne fournit pas d'identifiant OSM ni de géométrie permettant de prouver que le nœud précis est le site utilisé lors de la campagne.
- La source n'est pas un registre administratif du ministère ; elle est retenue comme corroboration opérationnelle secondaire, pas comme validation administrative définitive.
- Maintenir la catégorie CSI comme candidate plausible, sans statut « validé » ni import tant que le rapprochement avec la carte sanitaire/DHIS2 ou le district n'est pas obtenu.

**Décision complémentaire pour Samo :** les recherches font apparaître des mentions historiques du CSI Samo dans un inventaire de matériel sanitaire de 2004 et dans une étude ancienne sur le district de Tahoua. Ces mentions sont trop anciennes pour démontrer son fonctionnement actuel au 31 décembre 2025/2026 ; le candidat Samo reste donc en attente d'une preuve récente.

Aucune écriture D1, aucun alias, aucune fusion, aucune modification de taxonomie, seed ou logique métier, aucune publication ni aucun déploiement.


### Vingt-cinquième passe — clarification du référentiel sanitaire et statut des candidats non résolus (17 décembre 2026)

La page institutionnelle de présentation du Ministère de la Santé décrit explicitement plusieurs niveaux et types de structures : hôpitaux nationaux et régionaux, centres de santé de la mère et de l'enfant, hôpitaux de district, centres de santé intégrés (CSI), cases de santé, cliniques, cabinets médicaux et salles de soins. Elle donne des volumes nationaux agrégés, mais ne constitue pas une liste nominative des sites candidats.

Source officielle : https://www.msppas.ne/?page_id=176

**Conséquences pour le classement UPK :**
- Une « case de santé » est une catégorie de structure distincte d'un CSI. Ne pas convertir automatiquement les objets portant un nom générique de case ou une balise sanitaire en CSI.
- Une clinique, un cabinet médical, une salle de soins, une maternité et un hôpital ne sont pas des catégories interchangeables. Le nom commercial ou une balise isolée ne suffit pas à trancher.
- Les chiffres agrégés publiés par le ministère ne valident aucun candidat individuel et ne doivent pas servir à inventer des correspondances géographiques.
- Le ministère indique que la Direction de l'Organisation des Soins participe à l'élaboration de la carte sanitaire et au suivi des infrastructures. La carte sanitaire/DHIS2 ou une confirmation du district demeure donc la voie de rapprochement institutionnel à privilégier.

**Résultat des recherches nominatives complémentaires :** aucune source ministérielle nominative récente exploitable n'a été retrouvée dans cette passe pour CSI Samo, CSI Kindedji ou CSI Baram Dewi. Cela signifie « preuve non trouvée », et non « établissement inexistant ». Les trois candidats restent en attente ; aucune suppression ou requalification n'est justifiée.

**Contrôle éducatif — Lycée Issa Korombé :** le ministère de l'Éducation confirme une visite institutionnelle au lycée le 15 septembre 2026 dans le cadre des préparatifs de rentrée. Cela renforce fortement l'existence et l'activité de l'établissement. En revanche, la source ne permet toujours pas de démontrer que le polygone OSM `way/38846044` représente l'ensemble de l'établissement plutôt qu'un bâtiment ou une partie du campus. Maintenir la fiche en rapprochement spatial manuel avant import.

Sources : https://info.education.gouv.ne/2026/09/15/preparatifs-de-la-rentree-scolaire-2026-2027-la-ministre-dr-elisabeth-sherif-lance-lacheminement-des-fournitures-et-manuels-scolaires/
https://www.msppas.ne/?page_id=958

**Décision :** aucune promotion automatique au statut validé. Aucune écriture D1, aucun alias, aucune fusion, aucun changement de taxonomie, seed, logique métier, publication ou déploiement.


### Vingt-sixième passe — évolution du statut de quatre structures de Niamey (17 décembre 2026)

La consultation croisée de publications du Ministère de la Santé et de l'ANP révèle une évolution importante de la nomenclature sanitaire à Niamey en 2026 :

- Le ministère rapporte la visite du 1er avril 2026 dans les anciens CSI de **Lossougoungou, Lazaret, Madina et Talladjé**, désormais transformés en **hôpitaux de district** et équipés de blocs opératoires.
- Une autre publication ministérielle, consacrée au suivi des blocs opératoires, décrit les mêmes quatre sites comme des CSI visités le 1er mai 2026, tout en précisant que les blocs de Lossougoungou étaient déjà en activité et que le démarrage des trois autres était prévu en avril. La différence entre les dates/titres des publications n'efface pas l'information explicite de transformation en hôpitaux de district publiée par l'ANP.
- Le CSI de **Bagagi** a fait l'objet d'une réception officielle le 10 juin 2026 comme CSI de type II dans le district sanitaire de Dogondoutchi. Cette publication confirme l'institution, mais aucun rapprochement avec un objet du lot HOT examiné n'est établi ici.

Sources officielles :
- ANP, 1er avril 2026 — anciens CSI de Lossougoungou, Lazaret, Madina et Talladjé transformés en hôpitaux de district : https://anp.ne/quatre-nouveaux-hopitaux-de-district-a-niamey-le-ministre-de-la-sante-senquiert-de-la-mise-en-oeuvre-de-leurs-equipements/
- Ministère de la Santé — suivi des blocs opératoires de Lossougoungou, Lazaret, Madina et Talladjé : https://www.msppas.ne/?p=1366685
- Ministère de la Santé — réception officielle du CSI de Bagagi, 10 juin 2026 : https://www.msppas.ne/?p=1366699

**Conséquence directe pour le candidat HOT node/5481567800 — « Centre de Santé Intégré de Lazaret » :**
- Le nom historique de CSI Lazaret est corroboré, mais le statut institutionnel a évolué en 2026 vers **Hôpital de District**.
- Le candidat HOT reste un objet OSM ponctuel dont la correspondance avec le site institutionnel doit être contrôlée spatialement ; le document ne prouve pas que ce nœud désigne précisément l'hôpital actuel.
- Ne pas importer cette fiche sous la catégorie centre-sante-integre en se fondant uniquement sur son ancien libellé. Si le rapprochement spatial est confirmé par la carte sanitaire/DHIS2 ou le district, examiner une classification hopital conforme au statut actuel et conserver l'historique de source sans écraser les enrichissements manuels.
- Ne pas créer quatre fiches pour l'ancien CSI et le nouvel hôpital sur le même site : le changement de niveau doit être traité comme une évolution de statut/identité institutionnelle, pas comme deux établissements présumés distincts.

**Conséquence pour les trois autres sites :** Lossougoungou, Madina et Talladjé doivent être ajoutés à la liste de contrôle des hôpitaux de district actuels de Niamey, mais aucun des 26 objets HOT du lot n'a été relié à ces sites dans cette passe. Ne pas créer de correspondance par simple nom ou proximité supposée.

**Tahoua — limites de la mission ministérielle de juin 2026 :** l'ANP rapporte les visites du CSI de Kao, de l'Hôpital de District de Tchintabaraden, de la case de santé de Tounfafi, du CSI Mindaoudou, de l'Hôpital de District de Madaoua, du CSME de Tahoua et du CRTS de Tahoua. Cette source confirme des structures nommées et rappelle la distinction entre case de santé, CSI, hôpital de district, CSME et centre de transfusion ; elle ne fournit pas de correspondance démontrée avec les identifiants HOT du lot. Source : https://anp.ne/fin-de-la-mission-de-terrain-du-ministre-de-la-sante-et-de-lhygiene-publique-a-tahoua-le-ministre-garba-hakimi-dresse-un-bilan-positif-des-progres-enregistres-dans-la-mise-en-oeuvre-du-pdss-2022-2/

**Décision :** conserver Lazaret en rapprochement spatial et réviser sa catégorie cible potentielle à hopital si le site est confirmé ; ajouter Lossougoungou, Madina et Talladjé comme pistes officielles de HD sans les rattacher arbitrairement aux objets HOT. Bagagi, Kao, Mindaoudou, Tounfafi, Tchintabaraden, Madaoua, CSME et CRTS ne sont pas ajoutés au lot faute de correspondance OSM vérifiée. Aucun changement D1, aucun seed, aucune taxonomie ou règle métier modifiés ; aucune publication ni aucun déploiement.


### Vingt-septième passe — précision sur la preuve éducative CES Hikima (17 décembre 2026)

La recherche ciblée confirme que l'ANP a cité explicitement le **CES Hikima** parmi les établissements visités par le gouverneur de Maradi lors de la rentrée scolaire du 28 octobre 2024. Le journal public Le Sahel rapporte la même visite et le même nom. Les deux articles décrivent des élèves et enseignants présents à la reprise des cours.

Sources :
- ANP, 28 octobre 2024 : https://anp.ne/99-447-eleves-et-19-000-enseignants-de-la-region-de-maradi-reprennent-le-chemin-de-lecole/
- Le Sahel, rentrée 2024-2025 : https://www.lesahel.org/rentree-scolaire-2024-2025-eleves-et-enseignants-reprennent-le-chemin-de-lecole-sur-toute-letendue-du-territoire-national/

L'Annuaire statistique de l'Éducation nationale 2024-2025, publié par le ministère, fournit des tableaux de situation du secondaire par région et statut (tableau 52), mais les données consultées dans ce tableau sont agrégées ; elles ne suffisent pas à certifier nominativement l'établissement Hikima ni à résoudre la différence de désignation entre « CES Hikima » dans la presse publique et « CSP/HIKIMA » dans HOT. Source : https://info.education.gouv.ne/wp-content/uploads/2026/09/MEN-2025Annuaire_MENAPL_2024_2025_version_finale_valide.pdf

La rentrée 2026-2027 a été officiellement lancée à Maradi en octobre 2026, mais les comptes rendus consultés ne citent pas Hikima. Cette absence de mention n'est pas une preuve de fermeture ou d'inactivité. Aucun document nominatif 2025-2026/2026-2027 retrouvé dans cette passe ne résout la désignation ou le rapprochement spatial.

**Décision pour way/387385407 :** maintenir « existence d'un CES Hikima corroborée en 2024 » et « identité de l'objet OSM / désignation actuelle non résolue ». Ne pas promouvoir en fiche scolaire validée, ne pas remplacer CSP par CES et ne pas créer d'alias avant confirmation par le service régional de l'éducation ou un répertoire nominatif officiel. L'objet reste en revue manuelle.

Aucune écriture D1, aucune fusion, aucun alias, aucun changement de taxonomie, seed, règle métier, publication ou déploiement.


### Vingt-huitième passe — recontrôle D1 exact et collisions nominales (17 décembre 2026)

Un nouveau contrôle strictement en lecture seule a été exécuté sur la production D1 `upk`, pour les 26 identités OSM du lot de revue (14 santé, 9 éducation, 3 services financiers), après les dernières mises à jour documentaires.

**Identité technique exacte :**
- 26 candidats contrôlés ;
- 0 correspondance exacte dans `places` sur le couple `(osm_type, osm_id)` ;
- 26 identités absentes à l'instant du contrôle ;
- 0 ligne écrite.

Ce résultat confirme uniquement l'absence de doublon technique exact dans `places`. Il ne signifie pas que les candidats sont tous nouveaux ou importables.

**Collisions de nom exact normalisé repérées :** une seconde lecture a comparé les noms candidats aux noms normalisés existants dans `places` (et a également testé les alias exacts normalisés). Elle a révélé des collisions de nom, sans correspondance OSM exacte :

| Candidat HOT | Enregistrements UPK portant le même nom normalisé | Décision |
|---|---:|---|
| `way/503796364` — Ecole centre | 4 fiches « Ecole Centre » | Bloquer l'import ; examiner identité, géographie et éventuelle duplication interne existante. |
| `way/300680052` — Escola Mista | 1 fiche existante | Bloquer l'import ; rapprochement manuel requis. |
| `way/300680050` — Escola Mista | La même fiche existante que pour l'autre objet HOT | Ne pas fusionner les deux objets HOT entre eux ni avec la fiche UPK sans preuve spatiale/administrative. |
| `node/10997085732` — Kiosque Airtel | 2 fiches « Kiosque Airtel » | Bloquer l'import ; vérifier opérateur, identité du point et éventuelle duplication des fiches UPK. |

Les correspondances nominales ci-dessus sont des égalités sur la chaîne normalisée, pas des preuves que les entités représentent le même lieu. Le contrôle n'a pas appliqué de rapprochement flou, phonétique, translittération ou distance géographique. Les collisions de nom sont donc des **alertes de revue**, pas des doublons confirmés.

**Conséquences pour le manifeste de migration :**
- Les quatre candidats concernés par ces collisions restent en `held` / revue manuelle et sont exclus de tout lot d'insertion tant que le rapprochement n'est pas résolu.
- Les autres candidats ne sont pas automatiquement approuvés : ils restent soumis aux preuves documentaires, à la validation de catégorie, au rattachement administratif et au contrôle de géométrie.
- Les fiches UPK existantes ne doivent être ni supprimées, ni fusionnées, ni renommées dans le cadre de cette revue.
- Le contrôle exact OSM et les collisions de nom devront être relancés immédiatement avant toute future écriture, car la production peut évoluer.

**Périmètre et sûreté :** deux requêtes SELECT ont été exécutées ; `rowsWritten = 0` pour les deux. Aucun `INSERT`, `UPDATE`, `DELETE`, alias, source, import run, seed, changement de catégorie, publication ou déploiement n'a été effectué. Le lot reste en préparation, sans migration D1.


### Vingt-neuvième passe — détail des collisions et gel des candidats (17 décembre 2026)

Le contrôle nominal a été approfondi en lecture seule afin de rendre les alertes auditables. Les fiches UPK existantes suivantes ont été retrouvées :

| Nom normalisé | Fiches UPK existantes | Catégorie UPK | Coordonnées enregistrées (lat, lon) |
|---|---|---|---|
| `ecole centre` | `osm_node_10719239943`, `osm_way_1090774090`, `osm_node_9510787072`, `osm_node_3991294187` | `ecole` | 13.2430713, 2.7647604 ; 13.29859504, 2.95889238 ; 13.3406832, 2.3122158 ; 13.3653218, 9.2934602 |
| `escola mista` | `osm_way_616126515` | `ecole` | 12.99838146, 8.91295772 |
| `kiosque airtel` | `osm_node_10994453611`, `osm_node_10997059432` | `transfert-argent` | 13.5055696, 2.1117982 ; 13.5021296, 2.1150226 |

Les deux objets HOT `Escola Mista` (`way/300680052` et `way/300680050`) correspondent au même nom normalisé et rencontrent la même fiche UPK. Ils ne doivent pas être automatiquement fusionnés : les deux objets OSM ont des identifiants distincts et peuvent représenter deux bâtiments/parties d'un ensemble scolaire ou une duplication cartographique. Il faut comparer leurs géométries, distances et contexte administratif avec la fiche existante avant toute décision.

Pour `Ecole centre`, les quatre fiches UPK sont réparties sur des coordonnées très différentes ; le nom générique ne permet donc pas de conclure à une identité commune. Le candidat HOT de Koona (Tessaoua) doit être rapproché géographiquement et administrativement, et non par le seul nom.

Pour `Kiosque Airtel`, les deux fiches UPK sont proches l'une de l'autre et classées `transfert-argent`, mais cette proximité ne prouve ni qu'elles sont un seul point ni que le candidat HOT `node/10997085732` représente l'une d'elles. La présence du mot Airtel dans le nom n'est pas une preuve de statut d'agent actif, d'opérateur ou de réseau de paiement. Maintenir la catégorie et l'existence du point en vérification ; aucune correction de la taxonomie UPK n'est autorisée par ce seul constat.

**Gel du manifeste à ce stade :**
- 26 candidats sont encore contrôlés sans identité OSM exacte préexistante.
- 4 identités candidates avec collision nominale (`way/503796364`, `way/300680052`, `way/300680050`, `node/10997085732`) sont explicitement `held` jusqu'au rapprochement spatial et administratif.
- Les autres 22 ne sont pas automatiquement `confirmed` : les preuves sanitaires/éducatives et les tags HOT ne suffisent pas à valider la géométrie, la catégorie, l'activité actuelle ou l'absence de doublon par proximité/alias.
- Les candidats de santé dont l'ancien statut a évolué (notamment Lazaret) restent bloqués sur leur catégorie jusqu'à confirmation de l'identité du site et du statut courant.
- Les établissements scolaires représentés uniquement par un bâtiment, une résidence universitaire ou un libellé générique restent exclus d'une validation automatique.

**Limite du rapprochement :** ce contrôle a comparé des noms normalisés exacts et les alias exacts ; il n'a pas comparé les coordonnées des candidats HOT avec celles des fiches UPK, car la géométrie complète du lot HOT n'était pas disponible dans le dépôt de travail au moment de cette passe. Il ne faut donc pas présenter les collisions nominales comme des doublons confirmés, ni les absences exactes comme une autorisation d'insertion.

**Sécurité :** toutes les requêtes D1 de cette passe sont en lecture seule (`SELECT`). Aucune donnée de production, fiche, alias, source ou ligne `data_import_runs` n'a été modifiée. Aucune migration, publication ou mise en production n'a été déclenchée.


### Trentième passe — rapprochement spatial du lycée Issa Korombé avec D1 (17 décembre 2026)

Le candidat éducatif HOT `way/38846044` (« Lycée Issa Korombé ») a fait l'objet d'un premier rapprochement spatial avec les fiches de production D1.

**Éléments cartographiques consultés :**
- La fiche cartographique de l'objet OSM `way/38846044` le décrit comme un **bâtiment scolaire** portant `building=school`, centré autour de 13.51919, 2.10604. La source dérivée cartographique indique une surface d'environ 0,001 km² et un périmètre d'environ 150 m.
- La presse officielle et le ministère de l'Éducation avaient déjà corroboré l'existence actuelle du Lycée Issa Korombé, notamment une visite institutionnelle rapportée le 15 septembre 2026 dans le cadre des préparatifs de rentrée.
- Cette preuve institutionnelle confirme l'établissement, mais ne permet pas à elle seule de démontrer que le polygone OSM correspond au campus complet ou à une emprise autonome importable.

**Rapprochement D1 en lecture seule :**
Une recherche des fiches dans une fenêtre géographique d'environ quelques centaines de mètres autour du bâtiment a retrouvé notamment :
- `osm_node_3235249431` — « Lycée Issa Korombe », catégorie scolaire, coordonnées 13.5190498, 2.105696 ;
- `osm_node_11375310881` — « Leg Issa Korombé », catégorie scolaire, coordonnées 13.5189462, 2.1057988.

Ces deux fiches se trouvent à quelques dizaines de mètres du centroïde du bâtiment candidat. Elles peuvent représenter des entrées, des points d'intérêt ou des entités scolaires distinctes ; les données consultées ne permettent pas de conclure à une duplication certaine. En revanche, elles rendent l'insertion du polygone sans examen de la géométrie complète et de l'organisation du site risquée.

Sources cartographiques :
- https://mapcarta.com/fr/W38846044
- https://ne.geoview.info/lycee_issa_korombe%2C38846044w
- https://mapcarta.com/N3235249431
- https://mapcarta.com/N11375310881

**Décision :** `way/38846044` reste `held` pour rapprochement manuel. Ne pas créer une troisième fiche scolaire sur ce site avant d'avoir comparé le contour complet, les deux points existants, les éventuelles autres entités du campus et le référentiel nominatif du ministère. Ne pas fusionner, renommer ou modifier les deux fiches D1 existantes sur cette seule proximité.

La requête D1 était un `SELECT` uniquement ; résultat : 7 fiches retournées dans la fenêtre, `rowsWritten = 0`. Aucune insertion, mise à jour, fusion, suppression, création d'alias, publication ou modification de taxonomie n'a été réalisée.


### Trente-et-unième passe — examen des premiers candidats sanitaires et blocage administratif (17 décembre 2026)

#### Candidat `node/10210162431` — CSI de Téra

**Identité et preuve d'existence**
- La fiche cartographique de l'objet OSM identifie explicitement le nœud `10210162431` comme « CSI de Téra », avec le tag `healthcare=yes`, aux coordonnées 14.00439, 0.74064.
- Des sources institutionnelles et publiques antérieures corroborent l'existence d'un CSI à Téra. Une nouvelle publication de l'ANP du 8 décembre 2026 rapporte également une mission du ministre de la Santé dans le département de Téra, consacrée à l'inspection d'infrastructures sanitaires et à la transformation de certains centres en CSI de type 2. Cette publication ne permet toutefois pas, à elle seule, d'identifier le nœud OSM précis.
- Source cartographique : https://mapcarta.com/fr/N10210162431
- Source récente ANP : https://anp.ne/tillaberi-le-ministre-de-la-sante-visite-les-infrastructures-sanitaires-de-tessa-et-de-tera/

**Rapprochement D1**
- La recherche géographique autour du point a retourné les fiches de l'Inspection de l'enseignement de Téra, de la Direction départementale de l'hydraulique et de l'assainissement et du CSP Liptako Téra.
- Aucune fiche sanitaire existante n'a été retrouvée dans cette fenêtre et aucune correspondance exacte d'identité OSM n'était présente au dernier contrôle des 26 candidats.
- La catégorie UPK `centre-sante-integre` existe déjà (`cat-centre-sante-integre`).

**Blocage administratif**
- Le référentiel D1 contient le département Téra (`geo_NE_d_8334577`) et la région Tillabéri (`geo_NE_r_09`).
- La requête sur les communes rattachées à ce département n'a retourné aucune commune. La recherche de Téra dans `localites_administratives` n'a pas non plus retourné de localité.
- Des sources administratives nigériennes confirment que Téra est une commune urbaine du département de Téra, région de Tillabéri (notamment la brochure de décentralisation du ministère de l'Intérieur et les documents de diagnostic communal), mais l'identifiant de commune UPK n'est pas disponible dans le référentiel D1 consulté.

**Décision :** candidat prometteur, mais `held` avant insertion tant que le rattachement communal ne peut pas être effectué avec un identifiant de référentiel valide et que le point OSM n'est pas corroboré par une source sanitaire nominative liée précisément à cette implantation. Ne pas inventer d'identifiant de commune et ne pas créer de ligne administrative pour contourner l'absence. Aucune insertion partielle avec rattachement arbitraire.

Sources administratives :
- Ministère de l'Intérieur, brochure sur la décentralisation : https://interieur.gouv.ne/wp-content/uploads/2022/10/brochure_information_decentralisation.pdf
- Rapport d'étude Farié–Téra, 2025 : https://www.bnee.ne/wp-content/uploads/2025/05/RAPPORT_FINAL_PAR_FARIE-TERA_A-PUBLIER-21-05-2025.pdf

#### Candidat `way/602566166` — CSI Yantala

**Preuve d'existence de structures à Yantala**
- L'ANP rapporte une campagne officielle au CSI Yantala Haut le 3 octobre 2024 : https://anp.ne/niamey-lancement-officiel-de-la-campagne-de-depistage-de-lhepatite-b-chez-les-femmes-enceintes/
- Le Ministère de la Santé rapporte le lancement d'une campagne au CSI Yantala Haut en décembre 2023 : https://www.msppas.ne/?p=1365776
- Le Sahel rapporte en janvier 2024 une activité au CSI Yantala Nord : https://www.lesahel.org/consultations-et-nutrition-des-nourrissons-a-niamey-quand-lignorance-et-la-pauvrete-menacent-la-vie-des-enfants/
- Une étude publiée en 2025 décrit CSI Yantala comme site sentinelle de surveillance de la grippe pour la période étudiée 2010–2021 : https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0322288

**Ambiguïté d'identité**
- L'objet HOT/OSM `way/602566166` est présenté sur la cartographie comme « CSI Yantala », au point 13.52893, 2.08867, avec le seul tag `healthcare=yes`.
- Les sources institutionnelles distinguent les appellations Yantala Haut et Yantala Nord ; elles ne prouvent pas que le polygone/point du candidat représente l'un ou l'autre de ces sites.
- Le contrôle D1 autour du candidat a trouvé plusieurs équipements et établissements du secteur, notamment le Centre de Recherche Médicale et Sanitaire à proximité, ainsi que des fiches scolaires et administratives. Le contrôle nominatif `Yantala` retrouve des fiches existantes dans le quartier, mais aucune fiche sanitaire qui puisse être identifiée sans ambiguïté comme ce CSI.
- La fiche D1 « Maternité Yantala » est située à une autre position et ne doit pas être fusionnée ou assimilée au candidat.

**Décision :** `held` jusqu'à confirmation que l'objet OSM correspond précisément au CSI Yantala Haut, Yantala Nord ou à un troisième site. Ne pas créer d'alias « Haut » ou « Nord » et ne pas ajouter un point de santé générique sur la seule proximité des établissements du quartier.

**Sécurité de la passe :** toutes les vérifications D1 ont été exécutées en `SELECT` seulement. Aucun enregistrement, alias, source, import run, catégorie ou référentiel administratif n'a été modifié. Aucun lieu n'a été ajouté à D1 pendant cette passe.


### Trente-deuxième passe — candidats sanitaires Gamkaley et Bambeye (17 décembre 2026)

#### `node/10963211294` — CSI gamkaley, Niamey

**Corroboration de l'établissement**
- La fiche cartographique de l'objet HOT/OSM donne le nom « CSI gamkaley », les coordonnées 13.49638, 2.12389 et le type `healthcare=yes` : https://mapcarta.com/fr/N10963211294
- L'ANP a rapporté le 5 octobre 2020 une visite ministérielle au CSI Gamkallé parmi les centres de santé intégrés de Niamey : https://anp.ne/visite-dans-les-csi-de-niamey-la-prise-en-charge-du-paludisme-est-gratuite-ministre-sante/
- L'Annuaire des statistiques sanitaires 2025 du Ministère de la Santé (édition 2026), tableau des activités de santé de Niamey IV, mentionne explicitement le CSI Gamkallé. Le tableau 11 de l'annuaire 2024 répertorie aussi les CSI fonctionnels par district, et l'annuaire 2025 apporte une continuité statistique plus récente. Source : https://stat-niger.org/wp-content/uploads/annuaire_bulletin/annuaire/ministere_sante/Annuaire_Statistiques_Sanitaire_2025.pdf

**Rapprochement avec la production D1**
- Le candidat HOT `node/10963211294` est à environ 43 mètres de la fiche D1 existante `osm_node_3792287452`, « CSI de Gamkalé », coordonnées 13.4959999, 2.1236283, catégorie `cat_sante`.
- La fiche D1 possède déjà deux lignes de provenance OpenStreetMap pour l'identité `node/3792287452` (versions 2026-11-27 et 2026-12-08).
- Le candidat HOT est donc un second objet OSM proche portant le même nom d'établissement, tandis que la production contient déjà une fiche nominative et catégorisée pour le CSI. L'absence d'identité exacte pour `10963211294` n'autorise pas une nouvelle insertion.

**Décision :** `held` comme possible représentation cartographique secondaire/duplication de l'établissement déjà présent. Ne pas insérer une seconde fiche et ne pas rattacher une seconde identité OSM à la fiche existante tant que l'historique OSM et les géométries ne démontrent pas que les deux objets représentent exactement la même entité. La fiche D1 existante reste inchangée.

#### `node/13310638080` — CSI Bambeye, région de Tahoua

**Corroboration et contexte**
- La fiche cartographique identifie le CSI Bambeye aux coordonnées 14.71863, 5.09083, près de la mairie de Bambeye : https://mapcarta.com/fr/N13310638080
- L'annuaire officiel des statistiques sanitaires 2025 confirme l'existence de CSI fonctionnels au niveau du district de Tahoua, mais l'extrait nominatif consulté ne permet pas à lui seul de confirmer ce CSI précis. La proximité de la mairie et le nom OSM ne remplacent pas une source nominative d'établissement.
- La fiche cartographique signale le Cabinet de Soins Saouki à environ 130 mètres au sud-est. Ce cabinet est déjà enregistré dans D1 sous `osm_node_13310663580`, catégorie santé, coordonnées 14.717878, 5.0917106. Il s'agit d'un établissement distinct ; ne pas fusionner le cabinet avec le CSI.

**Rapprochement administratif**
- Le référentiel D1 consulté ne retourne aucune commune nommée Bambeye/Bambèye, même si le site cartographique le situe près de la mairie de la commune rurale de Bambeye.
- Sans identifiant de commune existant dans le référentiel, le rattachement administratif D1 ne peut pas être complété de façon fiable.

**Décision :** `held` jusqu'à preuve institutionnelle nominative du CSI et résolution du rattachement communal dans le référentiel UPK. Ne pas créer d'identifiant communal artificiel et ne pas assimiler le CSI au Cabinet de Soins Saouki.

**Sécurité :** les contrôles D1 de cette passe sont exclusivement des `SELECT` ; le résultat indique `rowsWritten = 0`. Aucune fiche, catégorie, source, alias ou ligne d'import n'a été modifiée.
