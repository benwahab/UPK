# Politique de qualité et d'intégration des données géographiques UPK

**Statut :** standard de référence adopté  
**Périmètre :** tous les pays présents et futurs dans UPK  
**Principe :** aucune donnée ne doit être inventée ni présentée comme vérifiée sans preuve.

## 1. Hiérarchie des sources

1. **Sources officielles nationales** : référentiels administratifs, limites, noms officiels, localités et identifiants. Elles priment pour la géographie administrative du pays.
2. **OpenStreetMap (OSM)** : établissements, équipements, adresses et objets cartographiques. Conserver les identifiants OSM et les obligations ODbL applicables.
3. **Overture Maps** : source complémentaire de lieux (Places), adresses et autres thèmes lorsque pertinents. Conserver GERS, les sources amont, la version du jeu et la licence exacte par fournisseur.
4. **Autres sources ouvertes autorisées** : seulement après vérification de la provenance, de la licence, de la date et du périmètre géographique.

Aucune source commerciale, fermée ou dont la licence est incertaine ne doit être importée.

## 2. Règles de fusion

- Ne jamais fusionner deux fiches sur le seul critère d'un nom identique.
- Utiliser d'abord les identifiants stables (OSM, GERS, identifiant officiel), puis comparer coordonnées, nom normalisé, catégorie, adresse et téléphone.
- Conserver les identifiants et la provenance de chaque source. Une fusion doit rester traçable et réversible.
- En cas de conflit sur le nom, la catégorie, l'adresse ou la position, conserver les valeurs sources et placer la fiche en contrôle plutôt que choisir arbitrairement.
- Ne pas écraser une correction vérifiée par un import automatique plus récent sans règle de priorité explicite.
- Les seuils de distance sont des signaux de rapprochement, pas une preuve automatique d'identité.

## 3. Statuts de qualité

- **Vérifié** : confirmé par une source officielle ou une vérification humaine documentée.
- **Source fiable** : source ouverte identifiée, cohérente et géolocalisée, mais pas encore confirmée indépendamment.
- **À contrôler** : conflit, doublon probable, coordonnées imprécises, source ancienne ou attributs essentiels manquants.
- **Rejeté / inactif** : faux positif, lieu fermé/supprimé confirmé ou donnée inutilisable.

Une fiche « à contrôler » ne doit pas être présentée comme un établissement vérifié. La publication et la vérification restent deux notions distinctes.

## 4. Métadonnées obligatoires par import

Chaque lot doit enregistrer :
- pays et périmètre géographique ;
- fournisseur, jeu de données et URL de provenance ;
- date de publication ou de mise à jour de la source ;
- date d'import et version exacte du snapshot ;
- licence et attribution requise ;
- nombre d'objets lus, ajoutés, mis à jour, fusionnés, mis en attente et rejetés ;
- règles de normalisation et de rapprochement appliquées.

Les licences ne doivent jamais être fusionnées en une licence globale simplifiée. Les obligations ODbL des données OSM doivent être respectées même si elles sont rapprochées de données Overture.

## 5. Contrôles bloquants avant import

- validation du schéma et des coordonnées (WGS84, latitude/longitude dans les bornes) ;
- contrôle du pays et de l'emprise : aucun objet hors du pays ciblé ;
- contrôle des identifiants, des doublons et des références administratives ;
- validation des catégories UPK ; aucune catégorie inventée ;
- détection des noms vides, coordonnées nulles ou manifestement erronées ;
- rapport de qualité reproductible ;
- tests d'import idempotent et de non-régression ;
- revue des licences et des attributions.

Un lot qui échoue à un contrôle bloquant n'est pas publié.

## 6. Spécificités Overture

Utiliser le thème Places comme complément de POI, pas comme preuve automatique qu'un établissement est encore ouvert ou exact. Lire le schéma Overture courant : depuis la version 2.0.0, la catégorisation repose sur `taxonomy` et `basic_category`, pas sur l'ancien champ `categories`.

Pour chaque enregistrement Overture, conserver autant que possible le GERS ID, les `sources`, le fournisseur, la ressource, la version, les attributs de confiance disponibles et la licence correspondante. Ne jamais attribuer une licence unique à toutes les sources Overture : les conditions diffèrent selon le fournisseur. Le thème Places n'inclut pas de données OSM ; cela ne supprime pas les obligations ODbL lorsque UPK rapproche ou construit une base dérivée à partir de données OSM.

## 7. Première extension : Bénin

Le référentiel officiel IGN Bénin est la source prioritaire pour les limites et localités administratives. Le catalogue IGN publie notamment :
- 12 départements ;
- 77 communes ;
- 546 arrondissements ;
- 5 291 localités et chefs-lieux de village/quartier.

Les jeux GeoJSON du catalogue IGN Bénin indiquent la Licence Ouverte / Open Licence 2.0 (Etalab), avec mention de la source. Les données doivent être téléchargées, archivées avec leur date et leur licence, puis contrôlées avant conversion vers les tables UPK. Les villages et quartiers officiels ne doivent pas être transformés automatiquement en établissements commerciaux.

Indicatif téléphonique international du Bénin : +229 (code pays ISO BJ).

## 8. Déploiement et publication

L'import de données et la mise en production sont deux opérations distinctes. Aucun nouveau pays ou lot de POI n'est considéré comme disponible en production tant que :
1. le snapshot et son rapport qualité sont versionnés ;
2. les migrations/imports ont été testés sur une base locale ;
3. les tests de recherche, de géolocalisation et de non-régression passent ;
4. l'import distant est exécuté avec succès ;
5. un contrôle post-import confirme les volumes et l'absence de fuite inter-pays.

Aucun environnement de staging ou worker supplémentaire ne doit être créé pour cette opération. La production UPK existante reste l'unique cible, et aucune mise en production n'est déclarée avant vérification.
