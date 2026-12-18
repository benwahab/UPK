# Météo du Niger dans UPK

## Périmètre
Le module météo est indépendant de l'accueil et n'intervient pas dans la recherche de lieux, les comptes, D1 ou les règles métier existantes.

Villes couvertes : Niamey, Maradi, Zinder, Agadez, Tahoua, Dosso, Diffa et Tillabéri. Interface disponible en français, anglais et arabe.

## Fournisseur
Le module utilise l'API publique Open-Meteo : https://open-meteo.com/
- Aucun compte ni secret API n'est nécessaire pour l'API hébergée.
- L'utilisation gratuite est adaptée aux usages non commerciaux conformément aux conditions du fournisseur.
- Les données météo Open-Meteo sont publiées sous licence CC BY 4.0 : l'attribution à Open-Meteo doit rester visible.
- Le service agrège des modèles météorologiques. Les valeurs actuelles sont des estimations issues des modèles et ne garantissent pas une observation directe par une station locale.
- Les alertes officielles ne sont pas fournies par cet endpoint et ne sont donc pas affichées comme alertes officielles dans le module.

## API UPK
- GET /api/weather?city=niamey&lang=fr
- Coordonnées des huit villes définies côté serveur.
- Endpoint : https://api.open-meteo.com/v1/forecast
- Variables actuelles : température, température ressentie, humidité relative, précipitations, code météo, vent et indicateur jour/nuit.
- Prévisions quotidiennes : minimum, maximum, probabilité maximale de précipitation et code météo sur trois jours.
- Fuseau horaire : Africa/Niamey ; vent en km/h.
- Cache HTTP : 5 minutes navigateur / 10 minutes CDN, stale-while-revalidate 15 minutes.
- Le composant rafraîchit toutes les 15 minutes et conserve le cache client pendant 10 minutes.
- Aucune clé API n'est requise et aucune clé fournisseur n'est exposée au navigateur.

## Interprétation
Les températures actuelles affichées sont les valeurs du modèle Open-Meteo au point géographique choisi. Elles peuvent différer d'une station météo physique ou de la température ressentie dans un quartier précis. L'heure de référence fournie par le modèle est affichée. Ne pas présenter ces données comme des mesures de station certifiées.

## Licence et attribution
Le code d'intégration UPK reste dans le dépôt du projet. Les données météo sont fournies par Open-Meteo sous CC BY 4.0 ; conserver le lien et l'attribution affichés dans le composant. Vérifier les conditions d'utilisation en vigueur avant tout changement de statut ou d'échelle d'exploitation.
