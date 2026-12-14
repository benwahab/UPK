# Cartographie satellite du Niger — UPK

**Statut :** conception validée par le propriétaire ; implémentation en cours.  
**Périmètre :** Niger uniquement (NE).  
**Décision :** ajouter les modes Plan, Satellite et Hybride sans remplacer ni fragiliser le fond vectoriel UPK existant.

## 1. Décision produit

- **Plan** : fond vectoriel UPK existant, PMTiles hébergé dans le bucket R2 upk-tiles.
- **Satellite** : imagerie optique Sentinel-2, sans routes ni libellés cartographiques superposés.
- **Hybride** : imagerie Sentinel-2 avec les routes, frontières, noms et lieux UPK au-dessus.
- Le mode Plan reste le mode initial et le repli sûr.
- L'imagerie ne se charge que lorsque Satellite ou Hybride est choisi.
- Le chargement reste progressif, les tuiles consultées sont mises en cache dans R2 et les versions sont identifiées.
- Les images sont découpées par la géométrie administrative exacte du Niger. Aucune image hors de cette frontière ne doit être publiée.

## 2. Source d'imagerie

Source candidate retenue pour l'ingestion : **Sentinel-2 Level-2A en Cloud-Optimized GeoTIFF (COG)**, catalogue STAC Earth Search / jeu public Sentinel-2 COG hébergé sur AWS.

- Données d'observation Sentinel-2 libres et ouvertes ; résolution native de 10 m pour les bandes visibles utilisées pour la couleur naturelle.
- Le jeu COG public est accessible sans compte AWS ni abonnement.
- Le catalogue est une source d'acquisition, pas un fournisseur de tuiles utilisé directement par l'application.
- Les données téléchargées ou lues sont transformées et mises en cache dans l'infrastructure UPK ; les navigateurs ne contactent pas AWS, Copernicus, MapTiler, CARTO ou un serveur de tuiles tiers pour afficher le fond.
- Une revisite satellite théorique d'environ cinq jours ne garantit pas une image exploitable tous les cinq jours : nuages, ombres, qualité radiométrique, disponibilité du catalogue et traitement peuvent retarder la mise à jour.
- L'acquisition conserve la date d'observation, l'identifiant de scène, la source, la licence et les contrôles qualité. Ne jamais présenter la date de publication du cache comme la date de prise de vue.

Une source externe d'observation reste nécessaire pour obtenir de nouvelles photographies du territoire : UPK ne peut pas fabriquer une nouvelle observation satellitaire. En revanche, l'affichage, le stockage, le cache, le découpage et le service des images restent sous le contrôle d'UPK. En cas d'indisponibilité de la source d'acquisition, les dernières images validées restent servies.

## 3. Frontière officielle de découpage

La géométrie existante en production dans D1 est la ligne admin_boundaries.id = ne-adm0-ne :

- Pays : Niger (NE), niveau ADM0.
- Source enregistrée : COD-AB IGNN.
- Licence enregistrée : CC BY-IGO.
- Version du jeu : 2023-07-20-v02.
- Import D1 : 2026-12-01.
- Géométrie : GeoJSON Polygon, un anneau extérieur, 808 sommets.
- Emprise mesurée : longitude 0.166250497 à 15.996980515 ; latitude 11.696969986 à 23.525030136.

Cette géométrie D1 est la source de vérité du découpage. La boîte englobante sert uniquement à accélérer la recherche des scènes ; elle ne sert jamais de masque de publication. Les pixels extérieurs au polygone sont transparents et ne sont pas livrés comme imagerie du Niger.

## 4. Architecture cible

### 4.1 Affichage et distribution

1. MapLibre continue d'utiliser les tuiles vectorielles PMTiles UPK pour le mode Plan.
2. Les modes Satellite et Hybride utilisent une source raster servie sous le domaine UPK.
3. Le Worker vérifie d'abord le cache R2, puis demande la génération d'une tuile manquante au processeur satellite.
4. La tuile générée est écrite dans R2 sous une clé versionnée, puis renvoyée au navigateur.
5. Les tuiles déjà générées restent disponibles ; une nouvelle révision d'imagerie ne détruit pas les versions précédentes.
6. Le mode Hybride superpose les couches vectorielles UPK utiles (routes, frontières, noms et lieux) à l'imagerie ; les aplats opaques du fond Plan ne doivent pas masquer la photographie.

Les URL de tuiles, les métadonnées et les polices restent de première partie. Aucune clé de fournisseur cartographique ne doit être requise dans le navigateur.

### 4.2 Acquisition et traitement

- Un traitement planifié consulte le catalogue STAC pour les scènes qui intersectent le Niger.
- La sélection privilégie les scènes récentes et les faibles couvertures nuageuses, mais le contrôle doit également être fait au niveau des pixels.
- Les bandes visibles et la couche de classification de scène sont utilisées pour une composition couleur naturelle et le masquage des nuages, cirrus, ombres et pixels invalides.
- Les scènes sont combinées par zone de grille Sentinel-2 ; une scène nuageuse ne doit pas effacer une observation plus ancienne et plus claire.
- Le processeur travaille par fenêtres/tuiles pour limiter la mémoire ; il ne doit pas charger toute la surface du Niger en RAM.
- Les résultats sont reprojetés dans la grille de tuiles Web Mercator, masqués par la géométrie ADM0, puis stockés dans R2.
- Les traitements sont idempotents : relancer un lot ne crée pas de doublons ni ne remplace une version de meilleure qualité par une version moins bonne.
- Le conteneur de traitement est séparé de ValhallaContainer : le calcul d'itinéraires ne doit pas être perturbé.

### 4.3 Actualisation et historique

- Le catalogue est vérifié automatiquement à intervalle régulier.
- Une nouvelle observation ne remplace une zone existante qu'après validation de la couverture, de la date, de la qualité et du masque nuageux.
- Une zone sans nouvelle image suffisamment claire conserve sa dernière version validée.
- Chaque publication possède une révision globale et des métadonnées par zone : scène(s), date d'observation, date de traitement, couverture nuageuse, source, licence et empreinte.
- Un échec d'acquisition ou de traitement ne supprime jamais le cache en production.

## 5. Sécurité et qualité

- Autoriser uniquement les clés de tuiles conformes à un schéma strict ; rejeter les traversées de chemin et noms arbitraires.
- Borner les niveaux de zoom et les coordonnées XYZ ; refuser les requêtes hors emprise du Niger.
- Limiter la taille des réponses, la concurrence et le temps de traitement.
- Ne jamais exposer de jeton ou d'identifiant secret d'acquisition dans le navigateur ou les journaux.
- Vérifier l'intégrité des GeoTIFF, les dimensions, la projection, les bandes, les valeurs NoData, la couverture et la transparence des pixels hors frontière.
- Conserver une attribution lisible et les métadonnées de provenance.
- Tester l'affichage sur mobile et réseau lent : mode Plan immédiat, chargement satellite à la demande, cache, reprise après échec et bascule sans écran gris.

## 6. Garde-fous de déploiement

- Ne pas modifier la logique de recherche GPS, les lieux, les itinéraires ou les règles métier.
- Ne pas modifier, remplacer ou redimensionner le conteneur Valhalla.
- Ne pas retirer le repli cartographique actuel tant que le fond vectoriel UPK et le mode Satellite n'ont pas été validés en production.
- Ne pas afficher un bouton Satellite qui pointe vers une source vide ou un faux fond.
- Les migrations D1, si nécessaires, sont additives ; aucune migration déjà appliquée n'est modifiée.
- Le déploiement reste sur main, après CI verte, vers l'unique production UPK.

## 7. Critères d'acceptation

1. Plan conserve le rendu, les interactions, les marqueurs, les itinéraires et les performances actuelles.
2. Satellite charge uniquement des tuiles servies par universpk.com.
3. Hybride affiche les routes et libellés UPK au-dessus de l'imagerie.
4. Aucun pixel satellite hors du polygone ADM0 du Niger n'est visible.
5. Les zones sans imagerie récente restent couvertes par la dernière image validée ou par le fond Plan.
6. Une erreur de source ou de traitement n'empêche jamais l'ouverture de la carte Plan.
7. Les images et leurs métadonnées sont conservées dans R2 avec une version et une provenance traçables.
8. Les tests automatisés vérifient les limites géographiques, les clés autorisées, le cache, les réponses Range/HTTP et les trois modes.
