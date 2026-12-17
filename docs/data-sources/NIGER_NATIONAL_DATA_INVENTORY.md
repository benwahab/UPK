# Référentiel national des sources de données — Niger

Dernière revue : 2026-12-17  
Périmètre : Niger uniquement  
Référence administrative de travail : **8 régions, 63 départements, 266 communes**.  
Le projet de nouveau découpage administratif n'est pas intégré.

## 1. Objet et règle de séparation

Ce document inventorie les sources identifiées pour enrichir UPK. Il ne constitue pas une preuve que chaque fichier a été téléchargé, contrôlé ou importé.

Trois ensembles doivent rester distincts :

1. **Référentiel administratif et statistique** : limites, codes, populations et indicateurs agrégés.
2. **Inventaire géographique importé** : objets issus des sources publiques ou institutionnelles, conservés avec leur provenance, leur version, leur licence et leur niveau de confiance.
3. **Référentiel UPK vérifié** : lieux contrôlés par UPK et ses modérateurs.

Un objet importé d'une source externe ne devient jamais automatiquement un établissement vérifié, un commerce inscrit ou un professionnel actif. Aucun import ne doit écraser les informations saisies et validées dans UPK. Les rapprochements incertains restent en revue.

## 2. Référence administrative

### INS Niger — référence de nomenclature et de statistiques

- Source : https://www.stat-niger.org/
- Annuaire statistique INS 2021–2025 (édition novembre 2026) : https://www.stat-niger.org/wp-content/uploads/annuaire_bulletin/annuaire/annuaire_statistique_ins_2021_2025_vf.pdf
- Utilisation : nomenclature historique des régions, départements et communes ; population communale 2021–2025 ; indicateurs statistiques.
- Référence retenue : 8 régions, 63 départements, 266 communes.
- Les statistiques INS sont des données agrégées, pas des coordonnées GPS d'établissements.

### OCHA COD-AB / HDX — géométries à rapprocher, pas à substituer

- Catalogue : https://data.humdata.org/dataset/cod-ab-ner
- Ressources annoncées : GeoJSON, GeoPackage/GDB, Shapefile et XLSX.
- Version 02 : 8 régions, 67 unités Admin2/SD0 et 266 communes ; révision de complétude indiquée au 30 octobre 2025 ; limites sources historiquement datées de 2006.
- Licence annoncée dans le catalogue : CC BY-IGO.
- **Réserve bloquante** : les 67 unités Admin2 ne doivent pas être renommées automatiquement « 67 départements ». Le référentiel UPK conserve les 63 départements INS. Construire et documenter une table de correspondance avant tout rattachement géographique automatique.

## 3. Sources géographiques nationales

### Geofabrik / OpenStreetMap Niger

- Téléchargement : https://download.geofabrik.de/africa/niger/
- Fichier PBF national actualisé régulièrement ; formats GeoPackage et Shapefile également proposés.
- Contenu potentiel : routes, bâtiments, hydrographie, localités, équipements, commerces, services, usages du sol et autres objets cartographiques.
- Licence : ODbL 1.0 ; attribution obligatoire aux contributeurs OpenStreetMap.
- Attribution : © les contributeurs OpenStreetMap.
- Le dépôt contient déjà une chaîne OSM Niger et des instantanés de candidats. Vérifier le manifeste et les imports existants avant tout nouvel import ; dédoublonner par type et identifiant OSM, pas seulement par nom.

### HOT — exports nationaux dérivés d'OpenStreetMap

- Documentation des couches : https://hotosm.github.io/hot-data-exports/reference/contents/
- Catalogue Niger : https://data.humdata.org/dataset?groups=niger
- Couches disponibles dans le schéma HOT : bâtiments, routes, voies d'eau, voies ferrées, équipements éducatifs, équipements sanitaires, localités habitées, services financiers, aéroports, ports, points d'intérêt.
- Formats et publications selon le jeu de données : GeoJSON, GeoPackage, CSV, Shapefile et autres formats SIG.
- Les exports sont dérivés d'OSM et peuvent recouvrir Geofabrik/OSM : ne jamais additionner les nombres HOT et OSM comme s'il s'agissait de lieux distincts.
- Vérifier la date, la licence et la ressource exacte de chaque couche avant import. Les couches HOT ne sont pas une validation officielle de l'existence ou du fonctionnement d'un établissement.

### GeoNames

- Source : https://www.geonames.org/
- Le dépôt contient déjà des instantanés GeoNames Niger. À utiliser pour les variantes de noms, localités et rapprochements, pas comme preuve d'activité commerciale ou d'existence actuelle.
- Conserver l'identifiant source et la date de l'instantané.

### Overture Maps

- Documentation : https://docs.overturemaps.org/
- Données globales publiées en Parquet, utiles pour compléter les lieux, bâtiments et réseaux.
- Les licences varient selon les sources contributrices et les thèmes ; vérifier la licence au niveau des données utilisées.
- Les scores de confiance ne sont pas une certification d'existence.
- Le dépôt contient déjà un audit Overture Niger. Respecter ses fichiers validés et ses règles de dédoublonnage ; ne pas réimporter des candidats non vérifiés.

## 4. Éducation

### Ministère de l'Éducation — annuaire statistique 2024–2025

- Portail : https://www.education.gouv.ne/
- Annuaire statistique 2024–2025 identifié dans les publications du ministère.
- Les tableaux distinguent notamment établissements recensés et établissements fonctionnels. Ne pas mélanger ces dénominateurs.
- Les chiffres cités dans la recherche documentaire comprennent 20 552 écoles primaires, 2 324 établissements secondaires et 4 288 structures préscolaires dans le fichier de recensement ; les tableaux de fonctionnement ont des volumes différents.
- Les tableaux régionaux et indicateurs d'infrastructures (eau, électricité, latrines, équipements) sont des données statistiques, pas nécessairement des positions GPS individuelles.
- Importer les tableaux comme statistiques datées et agrégées ; ne pas créer un point GPS par établissement à partir d'un simple total régional.

### UNICEF / GigaMaps / « Trouve mon école »

- Plateforme : https://maps.giga.global/
- Documentation/API : https://github.com/unicef/giga-maps
- Les informations découvertes indiquent une cartographie de 16 167 établissements scolaires au Niger en 2022 et un travail d'estimation de localisations supplémentaires. Les localisations estimées doivent être marquées comme estimations et ne pas être confondues avec les positions vérifiées.
- L'API GigaMaps nécessite une clé d'accès. Aucune clé UPK n'est actuellement enregistrée dans ce document.
- Avant extraction automatisée : obtenir l'accès autorisé, examiner les conditions d'utilisation, la licence, les champs, la date de chaque point et les indicateurs de précision.
- Ne pas intégrer les localisations estimées comme établissements confirmés.

### HOT Education Facilities

- Source dérivée OSM, mise à jour périodiquement.
- Utiliser comme inventaire géographique complémentaire et comme piste de contrôle des omissions, pas comme recensement scolaire officiel.

## 5. Santé

### Ministère de la Santé / SNIS / DHIS2

- Portail sanitaire : https://www.cartesanitaireniger.org/
- Le système national d'information sanitaire et DHIS2 comprennent des couches géographiques de formations sanitaires et des données administratives.
- L'existence d'une carte ou d'une couche DHIS2 ne signifie pas que l'export national est public. Vérifier les droits d'accès et obtenir un export autorisé.
- Les annuaires sanitaires contiennent des effectifs par type de structure ; les chiffres administratifs ne sont pas directement comparables aux points géolocalisés OSM/HOT.

### ORASTEC / UEMOA — Formations sanitaires du Niger

- Couche : https://orastec.uemoa.int/layers/geonode_data%3Ageonode%3AFormations_Sanitaires0
- Métadonnées : https://orastec.uemoa.int/layers/geonode%3Ageonode%3AFormations_Sanitaires0/metadata_detail
- Champs décrits : identifiant, nom, type, pays, région, source, longitude et latitude.
- Publication indiquée : mars 2025 ; fréquence de maintenance annoncée : annuelle ; attribution indiquée : Ministère de la Santé Publique.
- La page de métadonnées annonce des formats vectoriels, dont GeoJSON/JSON, CSV, Excel et Shapefile, ainsi que des services OGC WMS/WFS.
- **Réserve de licence** : les pages de couches apparentées affichent des licences différentes (Public Domain/USG pour l'une, licence non spécifiée pour l'autre). Ne pas réutiliser commercialement ni republier les données tant que la licence exacte de la couche téléchargée n'est pas établie. Conserver l'attribution au ministère.
- Examiner les doublons et les dates de vérification avant tout rapprochement avec HOT/DHIS2.

### HOT Health Facilities et Healthsites

- HOT : couche nationale sanitaire dérivée d'OSM.
- Healthsites : https://data.humdata.org/ (rechercher « Niger Healthsites »).
- Healthsites peut contenir des attributs plus détaillés (type, opérateur, source, spécialité, état opérationnel, horaires, lits, personnel, eau, électricité), mais recouvre souvent OSM/HOT.
- Licence annoncée pour l'export Healthsites identifié : ODbL. Vérifier la ressource et sa version exacte.
- Ne pas additionner les effectifs HOT et Healthsites ; rapprocher les objets par identifiants, coordonnées, nom et type.

## 6. Eau, assainissement et environnement

### IRH / SIGNER — Inventaire des ressources hydrauliques

- Des documents historiques indiquent un inventaire de plus de 25 000 points d'eau en 2022 et un système d'information géographique national associé.
- **Disponibilité non confirmée** : aucun export national récent, ouvert et vérifiable n'a encore été récupéré.
- Ne pas inscrire le chiffre de 25 000 comme nombre de points GPS importables. Rechercher un export officiel auprès du ministère compétent et documenter sa date, son système de coordonnées, les champs de fonctionnalité et la licence.

### PROSEHA / INS

- Enquête nationale utile pour les statistiques sur l'eau, l'assainissement et les conditions d'accès.
- Données d'enquête agrégées ou microdonnées selon les règles de diffusion ; ne pas les transformer en coordonnées de forages ou d'ouvrages individuels sans identifiant géographique réel.

### HOT / OSM — hydrographie et équipements liés à l'eau

- Couches voies d'eau, eau, points d'eau, fontaines, puits et autres tags cartographiques selon disponibilité.
- Les objets OSM peuvent représenter des cours d'eau, plans d'eau ou équipements ; conserver le type exact et ne pas les confondre.

## 7. Marchés, économie et services

### SIMA Niger

- Portail : https://www.stat-niger.org/ (rechercher SIMA / système d'information sur les marchés agricoles).
- Données publiques de prix sous formats tabulaires, avec observations par marché, période, produit et région.
- Les séries de prix sont des observations temporelles, pas des établissements distincts.
- Les informations disponibles indiquent des conditions spécifiques pour les extractions massives et les usages commerciaux ; l'accès API est réservé aux partenaires autorisés. Respecter ces restrictions et demander un accord avant extraction en masse.
- Distinguer la table des marchés (entités géographiques) de la table des prix (observations datées).

### HOT Financial Services et Points of Interest

- Banques, distributeurs, transferts d'argent, commerces, hébergements, restauration, stations-service, services publics, transport, loisirs, lieux de culte et autres POI selon les tags OSM.
- Source communautaire ; vérifier les doublons, les établissements fermés et les noms génériques.

## 8. Transport et infrastructures

Les couches HOT/OSM et Geofabrik peuvent fournir :
- routes et pistes, voies ferrées, voies d'eau ;
- aéroports et pistes d'atterrissage ;
- ports et terminaux fluviaux ;
- bâtiments et zones d'activité ;
- équipements de transport, arrêts, gares, parkings et stations-service.

Les listes d'aéroports ou de ports peuvent provenir de définitions différentes. Ne pas fusionner des décomptes de sources différentes sans contrôle des identifiants et de la géométrie.

## 9. Données humanitaires et démographiques complémentaires

### HDX / OCHA / HCR / WFP

- Catalogue Niger : https://data.humdata.org/group/ner
- Catalogue francophone de découverte : https://humanitairejobs.org/fr/banque-de-donnees/ner/
- Sources repérées : limites administratives, localités, installations sanitaires et scolaires, finance, aéroports, ports, prix de marchés WFP, présence opérationnelle 3W, besoins humanitaires, données de réfugiés HCR.
- Le catalogue secondaire facilite la découverte ; suivre le lien vers le producteur d'origine et vérifier licence, date, couverture et conditions d'usage.
- Les données humanitaires sensibles ou concernant des populations vulnérables ne doivent pas être transformées en fiches de lieux publics. N'importer que des données géographiques publiques et non sensibles, après examen de la finalité et de la licence.

### Indicateurs d'accessibilité HeiGIT

- Exemple : https://hot.storage.heigit.org/heigit-hdx-public/access/ner/NER_hospitals_access_wide.csv
- Indicateurs d'accessibilité aux hôpitaux et temps de trajet, selon les millésimes disponibles.
- Utilisation : analyse de couverture et identification des zones moins bien desservies, pas création de fiches d'hôpitaux.
- Licence indiquée pour le jeu identifié : CC BY-SA ; vérifier la version et l'attribution du fichier exact.

## 10. Géoportail de Niamey — source locale à conserver séparément

- Portail : https://www.modernisation-villes.ne/geoportail/
- Fichiers observés dans les requêtes réseau du portail :
  - https://www.modernisation-villes.ne/geoportail/data/quartiers_niamey.geojson
  - https://www.modernisation-villes.ne/geoportail/data/lieux_equipement3_2004.geojson
  - https://www.modernisation-villes.ne/geoportail/data/arrondissements.geojson
  - https://www.modernisation-villes.ne/geoportail/data/voie_adressees_actuelles.geojson
- Inventaire initial observé : 61 quartiers, 2 017 équipements, 5 arrondissements et 3 669 voies adressées.
- Le portail indique AMV comme maître d'ouvrage. Les mentions légales ne constituent pas une licence ouverte claire pour la réutilisation des géodonnées.
- Source limitée à Niamey ; ne pas la présenter comme couverture nationale. Conserver en attente juridique avant redistribution ou import commercial.

## 11. Règles obligatoires avant tout import

Pour chaque jeu de données :

1. Télécharger le fichier depuis le producteur ou une source de distribution reconnue ; enregistrer l'URL exacte et la date UTC.
2. Vérifier l'empreinte SHA-256, le format, le système de coordonnées, l'étendue géographique et la structure.
3. Enregistrer producteur, dataset, identifiant source, version, date source, licence, attribution et conditions d'utilisation.
4. Contrôler les coordonnées, géométries vides, objets hors Niger, noms manquants et valeurs incohérentes.
5. Rattacher aux 8/63/266 INS uniquement avec un code ou une correspondance documentée. Ne jamais inventer un code administratif.
6. Dédupliquer par identifiant natif de la source ; à défaut, combiner nom normalisé, catégorie, proximité géographique et autres attributs.
7. Garder plusieurs enregistrements de provenance lorsqu'un même lieu est confirmé par plusieurs sources.
8. Préserver les données UPK déjà vérifiées et ne jamais les écraser avec une valeur moins fiable.
9. Conserver les statistiques agrégées dans des tables/statistiques adaptées, pas dans des fiches d'établissements.
10. Produire un rapport par région, département et commune : volumes par source, recouvrements, doublons, coordonnées manquantes, qualité et couverture.
11. Les objets importés restent des candidats externes ; leur import ne vaut ni validation terrain, ni inscription professionnelle, ni preuve d'activité.
12. Respecter les licences : ODbL/attribution OSM, CC BY-IGO/OCHA, licences spécifiques Overture, conditions Giga, restrictions SIMA, et réserves ORASTEC/AMV.

## 12. État de réalisation au 17 décembre 2026

- La recherche documentaire a identifié les sources et les conditions ci-dessus.
- Le dépôt possède déjà des pipelines OSM Niger, des instantanés de candidats OSM/GeoNames et un audit Overture Niger.
- Des données OSM candidates existent dans le dépôt ; leur présence ne signifie pas que toutes les couches HOT, Giga, ORASTEC, INS, IRH ou SIMA sont importées.
- Aucun téléchargement et contrôle intégral des fichiers Giga, ORASTEC, HOT nationaux, IRH/SIGNER ou SIMA n'est attesté par cette revue.
- Aucun dédoublonnage multi-source complet ni matrice de couverture des 266 communes n'a encore été calculé.
- Aucun changement de schéma D1, import D1 de ces nouvelles sources ou déploiement de production n'est réalisé par la création de ce catalogue.
