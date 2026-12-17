# Audit d'acquisition et de rapprochement HOT — Niger

Date de contrôle : 17 décembre 2026  
Dépôt : `benwahab/UPK`, branche `main`

## Objectif et limites

Évaluer les exports HOT Niger comme sources complémentaires au catalogue UPK, éviter les doublons et préparer une revue des données. Cette démarche est strictement hors production.

- Aucun changement du schéma, des migrations ou des règles métier.
- Aucune écriture ni lecture de la D1 de production.
- Aucun enrichissement automatique, aucune suppression, aucune publication.
- Les rapprochements par nom ou proximité géographique ne sont pas exécutés.
- Les données sensibles relatives aux sites de déplacement ou de protection ne sont pas exposées.

## Sources et version

HOT publie des couches nationales dérivées d'OpenStreetMap, avec catalogue STAC et exports thématiques. Documentation : https://hotosm.github.io/hot-data-exports/

Catalogue STAC Niger : https://production-raw-data-api.s3.amazonaws.com/ISO3/NER/catalog.json  
Instantané des items : 1er décembre 2026 (ODbL-1.0).

Le workflow de découverte des métadonnées a réussi :  
https://github.com/benwahab/UPK/actions/runs/49968678758

Il a identifié 12 collections : airports, buildings, cultural_places, education_facilities, financial_services, health_facilities, points_of_interest, populated_places, railways, roads, sea_ports et waterways.

## Acquisition des quatre couches prioritaires

Le workflow d'acquisition, d'audit exact OSM et de profilage qualitatif a réussi :  
https://github.com/benwahab/UPK/actions/runs/49969811889

Artefact de revue : `upk-hot-ner-priority-geojson-and-audit`, 20 500 848 octets, identifiant `17077604162`. Il contient les quatre archives sources, les GeoJSON extraits, le manifeste avec SHA-256, les rapports de rapprochement et `hot-ner-audit/quality-profile.json`. Les étapes de téléchargement, rapprochement, profilage et publication de l'artefact ont toutes réussi.

| Couche | Entités HOT | Correspondances OSM exactes avec les 19 112 candidats UPK | HOT non présents dans les candidats |
|---|---:|---:|---:|
| Localités (`populated_places`) | 110 210 | 12 | 110 198 |
| Santé | 762 | 653 | 109 |
| Éducation | 3 452 | 2 762 | 690 |
| Services financiers | 439 | 436 | 3 |
| **Total** | **114 863** | **3 863** | **111 000** |

Les quatre couches n'ont aucun identifiant OSM manquant ni doublon interne détecté. La clé de rapprochement est exclusivement l'identifiant OSM stable (type + identifiant). Ces résultats signifient une identité technique commune, pas une validation métier de la catégorie ou des attributs.

Les candidats UPK forment un ensemble transversal de plusieurs catégories. Le nombre de candidats UPK absents d'une couche thématique n'est donc pas un indicateur de données manquantes dans cette couche.

## Qualification des contenus et anomalies

### 1. `populated_places` : ne pas intégrer en l'état

L'archive contient 110 210 entités, dont :
- 84 476 géométries Polygon et 9 MultiPolygon ; 25 725 géométries Point ;
- 25 865 objets avec un tag `place` ;
- 84 469 objets avec `landuse=residential` ;
- 20 572 objets avec un nom renseigné.

La distribution des valeurs `place` est principalement : village 14 909, hamlet 10 623, town 139, isolated_dwelling 134 et city 52, avec quelques autres valeurs marginales.

Le README fournisseur précise que l'export OEx applique l'union de filtres de catégories OSM, et non un filtre exclusif sur les lieux habités. Le volume de 110 210 ne représente donc pas 110 210 localités. Les 12 identités communes aux candidats UPK couvrent d'ailleurs des catégories hétérogènes (marché, santé, transport, tourisme, administration, hôtel, école, restaurant).

**Décision :** couche mise en réserve. Ne pas l'utiliser comme liste de localités ou comme source d'affectation administrative avant définition d'un filtre validé, contrôle des géométries et rapprochement documenté avec le référentiel INS.

### 2. Santé

762 entités : 567 points et 195 polygones. Tags dominants : clinic 215, pharmacy 189, hospital 167, doctors 68. Les rapprochements exacts donnent 461 candidats `sante`, 189 `pharmacie`, 2 `poste-sante` et 1 `administration`.

**Anomalie à revoir :** l'objet OSM `node:3900153018`, nommé « Centre de Transfusion Sanguine », porte `healthcare=blood_donation` mais le candidat UPK est classé `administration`. Ne pas le reclasser automatiquement.

### 3. Éducation

3 452 entités : 1 761 points et 1 691 polygones. Les tags incluent 2 551 `amenity=school`, 131 college, 43 kindergarten, 36 university, 5 research_institute et 1 library. Les 2 762 identités communes sont classées `ecole` côté candidats.

**Anomalie à revoir :** une entité `amenity=library` se retrouve dans les candidats `ecole`. La taxonomie UPK ne doit pas être élargie ou modifiée automatiquement ; décider si cet objet doit rester hors catégorie ou être traité par une catégorie existante adaptée.

### 4. Services financiers

439 entités : 431 points et 8 polygones. Tags : bank 210, money_transfer 138, atm 48, post_office 28, bureau_de_change 12 et mobile_money_agent 3. Les 436 identités communes se répartissent entre banque 210, transfert-argent 149, distributeur 48, administration 28 et hôtel 1.

**Anomalie à revoir :** l'objet OSM `node:10738891853`, nommé « homeland », porte `amenity=money_transfer` mais le candidat UPK est classé `hotel`. Ne pas fusionner ou reclasser automatiquement.

## Qualification des entités HOT non retrouvées dans les candidats UPK

L'examen des entités sans correspondance exacte dans les trois couches métier prioritaires isole **802 objets** (109 santé, 690 éducation, 3 services financiers). Ils ne sont pas ajoutés automatiquement : ils sont des pistes de revue, car l'absence d'identité dans le snapshot candidat ne prouve ni leur nouveauté ni leur validité métier.

- **Santé — 109 objets :** 82 ont un nom ; 66 points et 43 polygones. Tous n'ont pas de tag `amenity` ; 90 portent `healthcare=yes`, 5 `sample_collection`, 4 `laboratory`, 2 `nurse`, 2 `alternative`, 2 `birthing_centre`, et les autres valeurs sont isolées. Les noms comprennent notamment des CSI, cases de santé, cabinets de soins, maternités et laboratoires. Cette couche contient donc des pistes potentiellement pertinentes, mais `healthcare=yes` ne suffit pas à établir le niveau ou le type d'établissement. Vérifier aussi les doublons d'identité géographique et les bâtiments faisant partie d'un même complexe sans fusionner sur le seul nom.
- **Éducation — 690 objets :** tous sont des polygones ; seuls 71 ont un nom. 685 n'ont pas de tag `amenity`, mais les tags `building` indiquent 557 school, 106 university, 22 college et 5 kindergarten. Cinq autres portent `amenity=research_institute`. La revue des 71 noms montre que beaucoup désignent des composants de campus (amphithéâtres, salles, laboratoires, bureaux, services universitaires), et non des établissements indépendants. Quelques noms semblent désigner de véritables établissements (lycée, école, centre de formation), mais leur existence et leur absence du référentiel UPK doivent être confirmées individuellement. **Conclusion : ne pas interpréter les 690 objets comme 690 nouvelles écoles** ; il s'agit principalement d'emprises de bâtiments ou de parties de campus.
- **Services financiers — 3 objets :** les trois portent `amenity=mobile_money_agent`, deux ont un nom et tous sont des points. Ils sont des pistes de points de service mobile money, pas nécessairement des banques ou distributeurs automatiques. Vérifier leur pertinence dans la taxonomie UPK avant toute création de fiche.

Les 110 198 objets HOT non appariés de `populated_places` ne sont pas inclus dans ces 802 pistes : cette couche mixte a été mise en réserve et son volume ne constitue pas un nombre de localités ou de nouveaux établissements.

## Pré-tri des 802 pistes — version de travail du 17 décembre 2026

Un pré-tri heuristique a été produit à partir du fichier de revue HOT (802 lignes), sans utiliser de coordonnées et sans rapprochement par nom. Il ajoute à chaque ligne un statut de tri, un niveau de confiance indicatif, une justification et une action de revue. **Ce classement est une aide au travail, pas une validation humaine ni une décision d'intégration.**

| Couche | Pistes | Pré-tri | Interprétation |
|---|---:|---|---|
| Santé | 109 | 62 structures de soins potentielles ; 10 services spécialisés ; 10 à revoir ; 27 en attente | Les 62 noms évoquent une structure de soins, mais le tag générique `healthcare=yes` ne suffit pas à confirmer le type ou le statut. |
| Éducation | 690 | 9 établissements potentiels ; 58 composants de campus ; 4 à revoir ; 619 objets non qualifiés | Les 9 noms évoquent une institution ; ils restent à confirmer individuellement. Les 58 noms identifient des composants internes ; les 619 polygones sans nom restent des objets bâtiment non qualifiés. |
| Services financiers | 3 | 3 agents mobile money | Points de service potentiels ; ni banque ni ATM par défaut. |

Les 9 objets éducatifs classés « établissements potentiels » sont un groupe de présélection basé sur les noms, pas neuf écoles confirmées. Les 62 pistes santé sont également une présélection lexicale à contrôler. Les niveaux « élevée/moyenne/faible » expriment la confiance dans la règle de tri appliquée, pas la qualité ou l'exactitude de la donnée source.

Le CSV de travail contient les 802 identités OSM, noms et tags source, plus les colonnes `triage_bucket`, `confidence`, `triage_reason` et `next_action`. Il est conservé comme fichier de revue séparé ; il n'est pas un seed, n'est pas publié comme catalogue UPK et n'est pas importé en D1.

**Étape suivante :** vérifier d'abord les 9 candidats éducatifs et les 62 pistes santé contre des sources officielles ou des informations fiables, puis les 10 services spécialisés et les 10 cas santé ambigus. Les objets sans nom et les composants de campus restent hors création de fiches tant qu'une preuve d'établissement autonome n'est pas disponible.

## Règles de rapprochement et protection des données

- Un rapprochement automatique technique n'est autorisé qu'avec le couple exact type OSM + identifiant OSM.
- Les noms, adresses et coordonnées ne sont jamais des clés de fusion.
- Les rapprochements spatiaux éventuels seront présentés séparément comme suggestions de revue humaine.
- Une source supplémentaire ne doit pas écraser les corrections et enrichissements manuels d'une fiche existante.
- Les géométries surfaciques ou linéaires (bâtiments, routes, eau, rail) restent des couches géographiques distinctes, pas des fiches d'établissement.
- Le référentiel de travail administratif reste celui de l'INS : 8 régions, 63 départements, 266 communes. Les 67 unités OCHA Admin2 ne le remplacent pas.
- Aucun code administratif HOT n'est considéré validé pour l'affectation métier sans contrôle contre le référentiel INS.
- Aucune coordonnée de site sensible ou donnée individuelle n'est publiée dans les rapports.

## Prochaines étapes

1. Revoir manuellement les trois anomalies de catégorie identifiées (santé, bibliothèque, transfert d'argent) et les 12 recouvrements de la couche `populated_places`.
2. Définir un filtre de localités réellement habitées et vérifier les codes administratifs contre les 266 communes INS.
3. Examiner les 802 entités HOT non présentes dans les candidats UPK pour santé, éducation et services financiers (109 + 690 + 3), par tags, géométrie, qualité des noms et pertinence métier.
4. Pour l'éducation, isoler les quelques objets qui semblent désigner des établissements complets et exclure les salles, laboratoires, amphithéâtres et bâtiments internes aux campus. Pour la santé, confirmer les types et les structures complexes. Pour les trois agents mobile money, vérifier la catégorie métier retenue.
5. Produire une proposition d'enrichissement sans écraser les fiches existantes.
6. Soumettre tout import ou changement métier à une autorisation distincte.

Le profilage qualitatif automatisé a identifié 15 éléments à examiner : 12 recouvrements de la couche `populated_places`, 1 anomalie de classification santé, 1 bibliothèque classée `ecole` et 1 transfert d'argent classé `hotel`. Les 802 entités non appariées des trois couches métier sont également profilées par tags et géométrie dans `quality-profile.json` : santé 109 (82 nommées, 66 points, 43 polygones), éducation 690 (71 nommées, toutes surfaciques, dont 557 bâtiments school, 106 university, 22 college et 5 kindergarten), services financiers 3 (tous `mobile_money_agent`, 2 nommés). Ces indicateurs sont des pistes de revue, pas des corrections appliquées.

## Grille de décision pour la revue manuelle

Cette grille sert à préparer des propositions de fiches. Elle n'autorise ni création automatique, ni changement de taxonomie, ni publication.

### Éducation : établissement ou bâtiment de campus

- **Candidat établissement :** objet nommé qui désigne explicitement une école, un lycée, un collège, une université ou un centre de formation identifiable comme institution autonome. Vérifier son identité OSM, son nom officiel si disponible, son type et l'absence d'une fiche UPK correspondante.
- **Bâtiment ou composant de campus :** amphithéâtre, salle, laboratoire, bibliothèque interne, bureau, département, résidence ou bâtiment universitaire. Ne pas créer une fiche d'établissement distincte sur cette seule base.
- **Objet non qualifié :** polygone sans nom ou simple tag `building=school/university/college/kindergarten`. Le conserver en revue géographique ; ne pas le convertir automatiquement en établissement.
- **Recherche :** un `amenity=research_institute` doit être examiné séparément ; ne pas le classer automatiquement comme école.

### Santé : type et niveau de service

- Ne pas assimiler `healthcare=yes` à un type précis d'établissement.
- Distinguer les structures de soins (CSI, centre de santé, clinique, hôpital, maternité, cabinet) des services spécialisés (laboratoire, collecte d'échantillons, transfusion, soins infirmiers).
- Vérifier si un point ou polygone représente un établissement autonome, un bâtiment d'un complexe ou un service interne.
- La catégorie UPK proposée doit être justifiée par les tags et les éléments descriptifs ; toute ambiguïté reste en attente de validation humaine.

### Services financiers : agent mobile money

- Un objet `amenity=mobile_money_agent` décrit un agent ou point de service, pas automatiquement une banque, un ATM ou un distributeur.
- Ne pas le reclasser en banque ou distributeur sans preuve métier.
- Vérifier l'opérateur, le caractère actif et la catégorie UPK disponible. Si la taxonomie ne permet pas de le représenter proprement, conserver la proposition en attente plutôt que détourner une catégorie existante.

### Contrôles communs avant proposition

1. Vérifier l'identité exacte OSM (type + identifiant) et rechercher une fiche UPK existante par cette identité.
2. Ne jamais fusionner sur le seul nom, l'adresse ou la proximité des coordonnées.
3. Vérifier la cohérence entre nom, tags, géométrie et nature de l'entité ; une géométrie polygonale ne prouve pas qu'il s'agit d'un établissement.
4. Distinguer un établissement autonome de ses bâtiments, services et dépendances.
5. Signaler les données insuffisantes comme « à confirmer » ; ne pas inventer d'identifiant administratif ni d'affectation communale.
6. Toute proposition doit conserver la provenance HOT/OSM et être revue avant un éventuel enrichissement.
7. Exclure des exports publics de revue toute coordonnée ou information permettant de localiser des sites sensibles.

**État actuel :** fichiers HOT téléchargés et archives vérifiées ; rapprochement exact, profilage qualitatif et pré-tri des 802 pistes réalisés en lecture seule. La CI générale du commit précédent `46ca07909a015b84e914bccfe247ed4b4dfc3163` a réussi (y compris E2E). Le présent commit documentaire n'a pas encore de résultat CI confirmé. Aucune donnée HOT n'a été intégrée au seed UPK ou à D1 de production.
