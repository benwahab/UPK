# Météo du Niger dans UPK

## Périmètre
Le module météo est une fonctionnalité indépendante de l'accueil. Il ne modifie ni la recherche de lieux, ni les comptes, ni les données D1, ni les règles métier existantes.

Villes proposées : Niamey, Maradi, Zinder, Agadez, Tahoua, Dosso, Diffa et Tillabéri. Le composant est disponible en français, anglais et arabe.

## Fournisseur et licence
Le module utilise WeatherAPI.com côté serveur. L'offre Free annonce 100 000 appels mensuels et autorise explicitement l'usage commercial. Pour cette offre, WeatherAPI demande d'afficher son nom ou son logo comme source. Vérifier les conditions et quotas en vigueur avant toute montée en charge.

## Configuration
Ajouter la clé au Worker comme secret Cloudflare, jamais dans le code client ni dans un fichier versionné :

```sh
pnpm -C apps/web exec wrangler secret put WEATHERAPI_KEY --config ../../infra/wrangler.toml
```

La clé est disponible depuis le tableau de bord WeatherAPI.com : https://www.weatherapi.com/signup

Sans ce secret, l'API répond 503 et le composant affiche un état indisponible sans casser l'accueil.

## API
- GET /api/weather?city=niamey
- Liste blanche de villes définie côté serveur.
- Appel au endpoint Forecast de WeatherAPI, avec conditions actuelles, prévisions sur trois jours et alertes renvoyées par le fournisseur.
- La clé n'est jamais renvoyée au navigateur.
- Cache HTTP : 5 minutes navigateur / 10 minutes CDN, stale-while-revalidate 15 minutes.
- Le composant rafraîchit les données toutes les 15 minutes et garde les données en cache client 10 minutes.

## Interprétation des données
La température affichée est la valeur actuelle fournie par WeatherAPI pour la localité choisie. Elle peut provenir d'un mélange de modèles et d'observations disponibles ; elle ne doit pas être présentée comme une mesure garantie par une station située dans chaque ville. L'heure `last_updated` du fournisseur est affichée.

Les alertes sont uniquement celles renvoyées par WeatherAPI. Elles ne remplacent pas les bulletins et alertes officiels de la Direction de la météorologie nationale du Niger.

## Licence de code
Le composant et le proxy API ajoutés au dépôt UPK sont du code propre au projet. WeatherAPI reste un service tiers soumis à ses propres conditions.
