# UPK Niger — sources complémentaires hors OpenStreetMap

**Dépôt :** `benwahab/UPK`  
**Branche :** `main`  
**Vérification documentaire :** 17 décembre 2026  
**Périmètre :** lieux du Niger uniquement.

Ce document complète `DEEPSEEK_UPK_NIGER_OSM_INTEGRATION.md`. Il distingue les sources juridiquement réutilisables, les sources accessibles par API sous contrat et les sources dont l'accès/licence ne sont pas encore établis. Une source identifiée n'est pas une source déjà importée.

## 1. Décision de synthèse

| Source | Résultat de vérification | Réutilisation envisagée | Publication D1 |
|---|---|---|---|
| Overture Maps — Places | Jeu mondial public, GeoParquet, mises à jour mensuelles. Licences selon le fournisseur/source (CDLA Permissive 2.0, Apache 2.0, CC0 selon les enregistrements). Le thème Places indique explicitement ne pas contenir de données OSM. | **Priorité 1** : extraction Niger depuis la dernière release STAC, conservation de la licence et de la provenance au niveau de chaque source. | Pas encore importé dans cette opération. Extraction, dédoublonnage et contrôle de schéma requis. |
| Wikidata | Données structurées CC0 ; extraction par SPARQL/API et dumps. Le service SPARQL est recommandé pour des requêtes géographiques bien ciblées, pas pour des extractions massives mal cadrées. | **Priorité 2** : monuments, institutions, établissements remarquables et lieux avec coordonnées. | Pas encore importé. Les 382 éléments évoqués dans une recherche antérieure ne sont pas un décompte certifié actuel. |
| Foursquare Places API | API commerciale/pay-as-you-go ; licence API limitée, révocable et non transférable. L'accord interdit d'exposer à des tiers des portions importantes des données comme un catalogue commercialisable indépendamment. | **Pas d'import en masse** sans contrat/autorisation écrite couvrant expressément stockage durable, redistribution et affichage dans UPK. Utilisation API en temps réel uniquement dans les limites contractuelles. | Aucun import autorisé sur la base des seuls résultats de recherche antérieurs. |
| Géoportail AMV-Niger | La référence et les catégories annoncées dans des recherches antérieures n'ont pas été confirmées par une documentation officielle exploitable sur l'accès, le téléchargement et la licence. | **En attente** : identifier l'éditeur officiel, l'URL primaire, les jeux de données téléchargeables, la licence et les conditions de réutilisation. | Interdit tant que ces éléments ne sont pas établis. |
| OCHA / limites administratives | Source de référence potentielle pour les limites administratives, mais ce n'est pas un répertoire de POI. La licence et la version du jeu précis doivent être consignées à l'acquisition. | Complément géographique pour rattacher région/département/commune, jamais pour inventer un rattachement manquant. | Import séparé des référentiels administratifs après vérification de la version et licence. |

## 2. Overture Maps — source complémentaire prioritaire

Documentation officielle :
- Guide Places : https://docs.overturemaps.org/guides/places/
- Catalogue et découverte de release : https://docs.overturemaps.org/getting-data/cloud-sources/
- Données et stockage : https://github.com/OvertureMaps/data
- STAC : https://stac.overturemaps.org/
- Sources et licences : https://docs.overturemaps.org/guides/places/

Le thème Places contient des points représentant notamment commerces, écoles, hôpitaux, organisations religieuses, monuments et autres lieux. Il est diffusé en GeoParquet, sur AWS S3 et Azure Blob Storage, avec des releases mensuelles. La release doit être découverte depuis STAC ; ne pas coder en dur une date de release.

Attention :
- Les licences ne sont pas uniformes pour toutes les lignes. Conserver le fournisseur et la licence par enregistrement/source, selon le champ `sources` et la documentation de licence de la release.
- Le thème Places est annoncé comme ne contenant pas de données OpenStreetMap. Cela permet de traiter cette extraction comme un jeu complémentaire, mais ne dispense pas de dédoublonner avec le catalogue UPK existant.
- La documentation Overture signale des doublons, des enregistrements de faible qualité et des champs incomplets. Le score de confiance peut aider à filtrer les éléments suspects mais ne remplace pas le contrôle de doublons.
- Overture inclut une contribution Foursquare dans son jeu Places ; ne pas réimporter une seconde fois Foursquare séparément à partir de l'API.
- Une jointure avec le jeu OSM doit être évaluée au regard des règles de bases dérivées ODbL. Garder les jeux sources séparables et les licences explicites ; ne pas mélanger les lignes ni effacer leur provenance.

Procédure d'acquisition attendue :
1. Lire le catalogue STAC et sélectionner la dernière release disponible.
2. Extraire uniquement le Niger avec un filtre spatial vérifié (polygone national officiel ou bbox documentée), pas le monde entier.
3. Conserver les colonnes source utiles : identifiant Overture/GERS, noms multilingues, catégorie, taxonomie, coordonnées/géométrie, adresse, contacts/liens, score de confiance, sources et métadonnées de licence.
4. Conserver le GeoParquet brut et un manifeste d'import avec release, date d'extraction, requête/filtre spatial, compte de lignes, SHA-256 et versions d'outils.
5. Contrôler coordonnées, géométries, identifiants, licences et lignes sans nom.
6. Comparer les identités stables disponibles, puis effectuer une revue de proximité spatiale et de nom comme **signal** seulement. Ne jamais fusionner automatiquement sur le seul nom ou la seule proximité.
7. Écrire dans une table de staging ou un fichier candidat, calculer le nombre de nouvelles fiches, déjà présentes, ambiguës et rejetées.
8. Vérifier les résultats, puis importer les éléments admissibles dans le catalogue selon la politique de publication immédiate ci-dessous.

## 3. Wikidata — source complémentaire CC0

Documentation officielle :
- Licence : https://www.wikidata.org/wiki/Wikidata:Licensing
- Accès aux données : https://www.wikidata.org/wiki/Help:Data_access
- Service SPARQL et export : https://www.wikidata.org/wiki/Help:Queries

Les données structurées Wikidata sont publiées sous CC0. Le service SPARQL peut retourner des résultats géographiques et des exports JSON/CSV/GeoJSON. La documentation recommande des requêtes étroitement ciblées et déconseille le WDQS pour les extractions massives ou les recherches floues.

Procédure :
1. Requête géographique ciblant le territoire du Niger et les entités ayant des coordonnées.
2. Récupération de l'identifiant Q, libellés et alias, descriptions, coordonnées, types/classes, liens officiels et références/sources présentes.
3. Conserver l'identifiant Wikidata comme identité source et la licence CC0.
4. Exclure les entités sans coordonnées exploitables du catalogue cartographique ; les conserver dans un rapport séparé si elles restent utiles.
5. Dédoublonner sans fusion automatique. Une entité Wikidata peut compléter une fiche existante : ajouter une ligne de provenance seulement si l'équivalence est établie avec un niveau de preuve documenté.
6. Générer manifeste, compte, SHA-256 et rapport d'anomalies avant tout import.

Les chiffres historiques « 382 lieux à Niamey » sont un résultat exploratoire ancien et ne constituent ni un inventaire exhaustif ni un nombre prêt à importer. Il faut relancer l'extraction et produire un nouveau manifeste.

## 4. Foursquare — restrictions

Références officielles :
- API Places : https://docs.foursquare.com/data-products/docs/places-api
- Tarification : https://foursquare.com/pricing/
- Conditions API : https://foursquare.com/legal/terms/apilicenseagreement/

L'API est facturée selon les appels et les champs/endpoints. L'accord self-service décrit une licence limitée, révocable, non transférable et non sous-licenciable. Il autorise certains affichages dans le service du client mais interdit notamment de mettre à disposition des tiers des portions importantes des données comme un jeu indépendant.

Décision UPK :
- Ne pas scraper le site ni contourner l'API.
- Ne pas exporter les 399 résultats précédemment évoqués comme un catalogue autonome.
- Ne pas stocker durablement ou redistribuer les données au-delà des droits contractuels.
- Avant toute intégration persistante, obtenir et archiver une autorisation/contrat qui couvre explicitement la conservation, la mise à jour, l'affichage public et la redistribution des champs concernés.
- La présence de données Foursquare dans Overture ne donne pas à UPK un droit distinct d'extraire Foursquare directement ; utiliser uniquement la version et la licence effectivement déclarées par Overture.

## 5. Géoportail AMV-Niger et autres données officielles

L'existence d'une référence cartographique ou d'une liste de couches ne prouve pas que les données sont téléchargeables ni réutilisables. Avant toute ingestion, consigner :
- éditeur et URL officielle vérifiés ;
- nom exact du jeu et date/version ;
- format, couverture et nombre d'entités ;
- licence ou autorisation écrite ;
- attribution obligatoire ;
- conditions d'utilisation commerciale et de redistribution ;
- champs et identifiants stables ;
- procédure de mise à jour.

Sans ces informations, conserver la source dans l'inventaire documentaire mais ne pas importer ses données.

## 6. Politique de dédoublonnage multi-sources

Chaque lieu doit garder une identité interne UPK et une ou plusieurs identités source distinctes.

Clés sources :
- OSM : `(osm_type, osm_id)`
- Overture : identifiant Overture/GERS et identifiants source associés
- Wikidata : QID
- Foursquare : FSQ Place ID uniquement si un contrat autorise l'usage prévu
- source officielle : identifiant officiel natif.

Règles :
- Une identité source exacte déjà connue est idempotente.
- Une correspondance de nom, même normalisé, ne suffit pas.
- Une proximité géographique est un signal à examiner, jamais une preuve de fusion.
- Si une correspondance est certaine, ajouter la provenance à la fiche existante sans effacer ses champs manuels.
- Si elle est incertaine, créer un candidat distinct ou le mettre en attente de rapprochement, selon le schéma retenu ; ne pas fusionner.
- Préserver toutes les valeurs sources, la licence, l'attribution, la date/version et le lien source.
- Les champs inconnus restent NULL. Ne pas inventer de téléphone, horaires, adresse, quartier, commune ou nom.

## 7. Publication simultanée et vérification

Le propriétaire UPK a autorisé la publication immédiate des candidats admissibles lors de leur import. Cette règle s'applique aux sources dont la licence permet effectivement l'import et la redistribution.

Pour chaque nouvelle fiche admissible :
- `statut_publication='valide'`
- `statut_verification='a_verifier'`
- `actif=1`
- source et licence explicites ;
- provenance persistée ;
- affichage public avec indicateur « à vérifier ».

Ne pas inclure dans ce lot les sources dont les droits ne sont pas établis (notamment Foursquare direct et Géoportail AMV non documenté). « En même temps » signifie un lot coordonné après validation des fichiers et des licences, pas l'import aveugle de tous les résultats historiques.

L'import Overture et Wikidata doit être préparé dans des lots source séparés avec un manifeste commun de campagne. Une seule opération de publication coordonnée ne doit commencer que lorsque les deux extractions sont prêtes et contrôlées. Chaque lot doit être transactionnel ou idempotent, journalisé et vérifié par relecture D1. Si l'un échoue, ne pas annoncer la campagne complète comme publiée.

## 8. État d'exécution à ne pas falsifier

À la date de ce document :
- les 19 112 candidats OSM sont présents dans les 28 JSON du dépôt, mais l'import D1 de ce snapshot n'est pas confirmé par une lecture post-écriture ;
- les chiffres antérieurs Overture (1 737), Foursquare (399) et Wikidata (382) sont des résultats exploratoires non revalidés dans une extraction reproductible ;
- aucun fichier candidat Niger Overture ou Wikidata vérifié, accompagné d'un manifeste/empreinte et d'un rapport de dédoublonnage, n'a été établi par cette vérification documentaire ;
- aucun import D1 hors OSM n'est confirmé ;
- Foursquare direct et Géoportail AMV restent bloqués jusqu'à preuve des droits et de l'accès.

Ne pas annoncer que les lieux non-OSM ont été publiés. Il faut d'abord acquérir les extractions réelles, les valider et exécuter la campagne coordonnée.

## 9. Consignes de reprise pour DeepSeek

1. Lire ce document et le dossier OSM complet.
2. Auditer le schéma D1 réel (`places`, `place_sources`, `data_import_runs`) et les endpoints de recherche/carte.
3. Construire l'extracteur Overture Niger à partir du STAC courant.
4. Construire l'extracteur Wikidata Niger avec une requête SPARQL ciblée, respectant les limites du service.
5. Générer deux jeux candidats séparés, manifests, SHA-256 et rapports.
6. Comparer les candidats aux 19 112 OSM et aux fiches déjà présentes en D1, sans fusion automatique.
7. Préparer un importeur multi-source idempotent, avec publication immédiate/non vérifiée et provenance par source.
8. Ne pas inclure Foursquare direct ni AMV tant que leurs droits ne sont pas prouvés.
9. Lancer les contrôles CI et l'import coordonné uniquement avec les données vérifiées.
10. Après écriture, relire D1 et rapporter les nombres exacts par source : lus, admissibles, déjà présents, insérés, en attente, rejetés et liens de provenance.

Ne jamais demander une reconnexion GitHub ou Cloudflare : utiliser les connexions déjà disponibles. Travailler directement sur `main` dans `benwahab/UPK`. Ne pas changer les règles métier hors du périmètre de cette intégration.
