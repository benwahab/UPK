# UPK — Conventions du dépôt

## Règles de travail

- **Un seul dépôt, une seule branche : `main`.** Jamais de branche, jamais de
  tag, jamais de pull request.
- Jamais de `push --force`, de rebase ou d'amendement d'un commit poussé.
- Commits atomiques, message explicite, pipeline vert avant tout déploiement.
- Retour arrière par `git revert`, jamais par reset.
- Aucune dépendance ni artefact Lovable, aucune dépendance Supabase.

## Périmètre géographique en vigueur (décision du propriétaire, 2026-12-05)

- UPK est actuellement réservé au **Niger uniquement** (`NE`).
- Le catalogue pays actif, les formulaires de contribution et de création de compte, les API d'inscription et les référentiels administratifs exposés ne doivent proposer ni accepter aucun autre pays.
- Toute ancienne liste multi-pays et tout état antérieur mentionnant ML, BF ou BJ comme pays activés sont historiques et obsolètes pour la production actuelle.
- Ne réimporter ni réactiver un autre pays sans autorisation explicite du propriétaire. Conserver les fonctionnalités et schémas génériques nécessaires, sans conserver de données géographiques étrangères dans la base active.

## Stack (v2)

- Web : TanStack Start (SSR, PWA installable desktop + mobile) sur Cloudflare Workers.
- Mobile : PWA mobile en v1.0 ; Expo ou TWA en v1.1 si besoin Play Store.
- API : tRPC sur Workers.
- Données : D1 (SQLite) + Drizzle. Fichiers : R2.
- Auth : Better Auth. Anti-abus : Turnstile + rate limiting.
- Langues : français, anglais, arabe (RTL).

## Structure

```
apps/web        TanStack Start (SSR, PWA desktop + mobile)
apps/mobile     Expo (v1.1, si besoin natif)
packages/domain types, Zod, normalisation, distance, scoring
packages/db     schéma Drizzle, migrations SQL, client D1
packages/api    routeur tRPC, contexte, permissions
packages/i18n   catalogues fr/en/ar, formatage, RTL
packages/ui     tokens de design (TS + CSS)
infra/          wrangler.toml, script de seed
seed/           données OpenStreetMap (ODbL)
docs/           cahier des charges, architecture, plan
```

## Commandes

```
pnpm install
pnpm dev          # turbo run dev
pnpm typecheck    # turbo run typecheck
pnpm test         # turbo run test
pnpm build        # turbo run build
pnpm lint         # eslint .
pnpm seed:sql > /tmp/seed.sql

# D1 locale (même état que wrangler dev)
pnpm -C apps/web exec wrangler d1 migrations apply upk --local \
  --config ../../infra/wrangler.toml --persist-to .wrangler/state -y
pnpm -C apps/web exec wrangler d1 execute upk --local \
  --config ../../infra/wrangler.toml --persist-to .wrangler/state \
  --file=/tmp/seed.sql


## État au 2026-12-01 (extension Bénin chargée)

- Pays activés : `NE`, `ML`, `BF`, `BJ`. Source de vérité :
  `packages/domain/src/countries.ts` (`ENABLED_COUNTRY_CODES`,
  `PHONE_PREFIX_BY_COUNTRY`, `enabledCountryCodeSchema`). Ne plus coder les
  pays en unions locales dans les formulaires ou l'accueil.
- Migration `0014_admin_boundaries.sql` appliquée : table `admin_boundaries`
  avec ADM0–ADM3, géométries GeoJSON, code, parent, source, licence, version.
  `packages/api/src/geo.ts` résout pays, région, commune et arrondissement par
  point-in-polygon, puis la ville la plus proche dans le même pays.
- Limites administratives en production : 1 575 polygones ADM0–ADM3 pour
  NE, ML, BF et BJ (ADM0 4, ADM1 57, ADM2 351, ADM3 1 163), sans parent
  orphelin. Sources COD-AB HDX : IGNN, IGM, IGB, CC BY-IGO ; BJ vient de
  l'IGN Bénin. Les géométries sont simplifiées à environ 100 m pour tenir dans
  une instruction D1.
- Bénin en production : 5 291 localités IGN, 77 villes/communes,
  546 arrondissements, **13 244 lieux OSM**, tous rattachés à une ville et à un
  arrondissement ; 1 671 téléphones normalisés.
- Scripts : `infra/scripts/import-admin-boundaries.py` (COD-AB officiel),
  `infra/scripts/import-benin-ign.py` (IGN, Licence Ouverte 2.0) et
  `infra/scripts/import-benin-osm.py` (OSM, ODbL 1.0). Les imports génèrent du
  SQL chunké et idempotent ; l'administratif ne crée pas de commerces.
- Alias : `place_aliases` contient 1 693 alias pour 1 582 lieux, dont
  1 612 `type='alias'` et 81 `type='brand'`
  (`name:fr`, `name:en`, `name:ar`, `alt_name`, `official_name`, `old_name`,
  `short_name`, `loc_name`, `int_name`). Les termes purement génériques
  (`مسجد`, `École primaire`, `Church`, `Customs`, etc.) sont filtrés par
  `GENERIC_ALIAS_TERMS`. `backfill-place-aliases.py` rejoue
  l'extraction depuis `places.osm_tags` sans réimporter les lieux. Migration
  `0015_place_aliases_index.sql` ajoute l'index de préfixe et
  `0016_place_alias_type.sql` ajoute `type` (`alias` ou `brand`). La fiche lieu
  expose `aliases` (`{ alias, langue, source, type }`), affiche « Aussi appelé »
  pour les alias et « Marque » pour les marques (`BOA`, `UBA`, `Oilibya`, etc.),
  avec la langue entre parenthèses quand elle n'est pas `fr` ; les résultats et
  suggestions exposent `matchedAlias`, `matchedAliasLangue` et
  `matchedAliasType`.
- `places.arrondissement_id` est maintenant alimenté par les imports. Les
  catégories sont résolues par `slug` en SQL, pas par identifiant codé en dur
  (`cat_services_professionnels` et `cat_services-professionnels` coexistent
  selon l'historique de la base).
- Téléphones : un numéro international avec préfixe connu est accepté de 11 à
  15 chiffres (couvre +213 à 12 chiffres) ; les formats à parenthèses
  incomplètes restent rejetés.
- Vérifications : lint, 6 typechecks, 54 tests domaine, 10 i18n, 76 API
  (dont `geo.test.ts`), build web verts.
- Production : commit `3abeacc`, Worker `361c4252-c934-40fd-b3c1-766d9e7414c1`.
  Sauvegardes : `r2://upk-backups/d1/upk-20261201T145633Z.sql.gz`,
  `r2://upk-backups/d1/upk-20261201T205028Z.sql.gz` avant l'import des
  limites, puis `r2://upk-backups/d1/upk-20261201T211408Z.sql.gz` avant les
  alias OSM, et `r2://upk-backups/d1/upk-20261201T215726Z.sql.gz` avant les
  alias Overture. Migration `0016` et classification de 81 alias de marque
  (`docs/overture/brand-alias-backfill.sql`). Nettoyage des alias génériques : 19 supprimés
  (`مسجد` 6, `École primaire` 4, `Church` 3, `Customs` 3, `Primary school` 3),
  rollback dans `docs/overture/generic-alias-rollback.sql`. Sauvegarde avant
  migration : `r2://upk-backups/d1/upk-20261201T221606Z.sql.gz`. Contrôles : `/fr`, `/en`, `/ar`, session auth et recherche
  `country=BJ` répondent 200 ; une recherche BJ ne renvoie aucun lieu de
  Niamey ou Bamako, et inversement. Niamey et Ouagadougou résolvent ADM0 →
  ADM3 ; Bamako s'arrête à ADM2, niveau le plus fin du COD-AB malien.
- Journal d'import : `osm-bj-2026-12-01` et
  `ign-bj-admin-boundaries-2026-09-21` sont désormais présents, comme les
  trois lots `cod-ab-*`. `import-benin-osm.py` écrit maintenant son run.
- Contribution : le pays sélectionné est vérifié par point-in-polygon
  (`resolveCountryAt`) avant la ville la plus proche. La hiérarchie ADM1–ADM3
  (`resolveAdminHierarchyAt`) est stockée dans `places.metadata.admin` et
  affichée dans la file de modération. Une position hors pays lève
  `LOCATION_COUNTRY_MISMATCH` ; une position hors couverture lève
  `LOCATION_NOT_RESOLVED`. Tests : 75 API.
- Recherche par alias : un alias exact est traité comme un nom
  (`intent = "nom"`, `exactNameMatch = true`) et passe avant les résultats
  textuels. Les suggestions utilisent le préfixe d'alias ; la recherche tente
  le préfixe puis la sous-chaîne seulement quand elle n'a aucun résultat. Les
  filtres pays, catégorie, région, ville et rayon s'appliquent aux alias. Les
  résultats trouvés uniquement par alias sont paginés par curseur
  (`m = "alias"`, `am = exact | prefix | contains`), avec la longueur d'alias,
  `alias`, `nom` et `id` comme clé.
- Requêtes longues : au-delà de 40 caractères, les motifs `LIKE` de quartier
  et de ville sont désactivés pour éviter `LIKE or GLOB pattern too complex`
  sur D1 ; la comparaison exacte et le repli flou restent actifs.
- Alias Overture : `infra/scripts/backfill-overture-aliases.py` reprend les
  50 correspondances OSM fortes de `docs/overture/duplicates-osm.csv` et
  `enrichments-osm.csv`, ignore les marques génériques (`Shell`, `Total`,
  `TotalEnergies`) et a ajouté 21 alias `source='overture'` (1 712 alias au
  total). Les alias Overture issus des variantes `names.rules` ne sont pas
  encore repris. Les alias génériques OSM (`مسجد`, `سوق`, `الدرك`, etc.)
  restent présents quand OSM les fournit. Le catalogue africain existe, mais
  `ENABLED_COUNTRY_CODES` reste la liste d'activation manuelle des quatre pays
  de la vague 1.

## État au 2026-12-04 (recherche limitée au pays de la personne)

- Cause du « Bénin partout » : le catalogue contient 13 244 lieux BJ et la
  recherche de l'accueil envoyait `allCountries: true`, sans limiter le pays.
- Règle (owner) : avec une position, `search.places` et `search.suggest` ne
  renvoient que les lieux du pays de la personne (`resolveCountryAt` ADM0, puis
  vote des lieux les plus proches ; `countryCode` explicite prioritaire).
  GPS obligatoire et recherche bloquée sans position : inchangés (voir
  `docs/AI_HANDOFF.md` §4 et §11).

## Décisions structurantes

- **ADR-008** : PWA installable desktop et mobile pour la v1.0 ; Play Store
  différé en v1.1 (TWA en priorité, Expo seulement si besoin natif prouvé).
- Le dépôt reste sur une seule branche `main`, sans tag ni pull request.

## État au 2026-11-21 (assistant vocal et recherche intelligente)

- Assistant monté dans `apps/web/src/routes/$locale.tsx` ; panneau accessible
  sur toutes les pages, champ écrit toujours disponible.
- Accueil vocal une fois par ouverture (`greetedThisOpen`), heure locale via
  `Intl.DateTimeFormat` : Bonjour 05:00–13:59, Bonsoir sinon. Désactivation
  persistée dans `localStorage` (`upk-assistant-greeting`).
- Langues : `fr`, `en`, `ar` ; `ha` (`ha-NG`) et `za` (`dje`) expérimentaux.
  La voix dépend des API et voix système du navigateur ; ne pas promettre une
  qualité acoustique non testée sur appareil réel.
- `packages/domain/src/assistant.ts` : parseur pur (salutation, catégorie,
  proximité, nom, question complémentaire), alias fr/en/ar/ha/za, période de
  salutation et fuseau. Il reconnaît aussi une catégorie fautive au milieu
  d'une phrase, sépare une ville/un quartier et ignore les modificateurs
  (« ouverte », « pas cher »).
- `packages/i18n/src/assistant.ts` : messages des trois langues, dont les
  messages exacts de lieu introuvable et d'incompréhension.
- Recherche : alias de catégories multilingues, repli flou même quand FTS
  renvoie des résultats, correction proposée (jamais substituée), quartiers et
  villes fautifs. Le nom exact reste prioritaire. Le repli flou est fusionné
  puis tronqué à `limit`; une catégorie explicite ne mélange plus son libellé
  avec un texte d'une autre catégorie.
- Audit recherche : le total est exact uniquement si la page n'est pas pleine ;
  le curseur est un keyset opaque (clé de tri + nom + identifiant), sans
  offset profond. L'accueil expose « charger plus ». Il reste des écarts
  fonctionnels : pas de filtres région/ville/quartier ni de rayon complets
  dans l'accueil, et les suggestions après zéro résultat ne sont pas encore
  branchées sur l'accueil (Ben les propose).
- Suggestions `search.suggest` dès le premier caractère (débounce 180 ms,
  index préfixe, FTS, variantes phonétiques et première lettre, sans `COUNT`),
  navigation clavier et liste accessible. Les fautes de frappe courantes sont
  absorbées par Damerau-Levenshtein et une clé phonétique.
- Voix : jusqu'à cinq hypothèses par énoncé, choisies par confiance puis par
  interprétation (catégorie/proximité). La transcription intermédiaire remplit
  le champ ; seule la transcription finale déclenche la recherche.
- Écrit : suggestions `search.suggest` après 220 ms dans le panneau de Ben ;
  un clic ouvre la fiche. Si l'intention est inconnue, Ben interroge
  `search.places` avant de répondre qu'il n'a pas compris.
- Aucun résultat : message exact + lien vers `/$locale/contribuer`. Aucun
  nouveau circuit de contribution.
- Tests : 41 domaine, 10 i18n, 44 API, 24 parcours E2E (52 exécutions,
  49 passés + 3 ignorés en local desktop + Pixel 5 ; installation desktop et
  PWA sans `E2E_BASE_URL`), 6 typechecks, lint et build verts. Les tests vocaux
  simulent les API navigateur ; un test micro réel reste à faire sur Android
  2 Go / 3G.
- Build client : 853 681 octets, +88 347 octets par rapport à la référence
  (765 334) ; chunk assistant ~15,9 ko (5,2 ko gzip). Voir
  `docs/ASSISTANT.md`.
- Production : commit `8d90c86` déployé (version Worker
  `89a90dae-650b-4853-be2f-e61364734c43`) sur
  `https://upk.benwahab111.workers.dev`. Dernier contrôle : `/fr`, `/en`,
  `/ar`, `/fr?q=pharmacie` et `/api/auth/get-session` répondent 200 ; deux
  parcours assistant de production passent. Le quota gratuit de lectures D1
  avait bloqué la production : surveiller ce quota et privilégier cache,
  rate limiting et totaux approximatifs.

## État au 2026-12-01 (qualité, keyset, sitemaps, Bénin)

- Pagination `search.places` en keyset : le curseur contient la dernière clé
  de tri (`exact_key`, rang FTS ou distance, vérification, téléphone, nom,
  identifiant). Le repli flou ne s'exécute que sur la première page.
- Sitemap index `/sitemap.xml` : sitemap statique + un sitemap par pays/ville
  (`/sitemaps/<pays>.xml`, `/sitemaps/<pays>-<ville>.xml`, pagination
  `-pN.xml` au-delà de 45 000 URLs). Plus de sitemap unique géant.
- Téléphones : `normalizePhone` accepte les listes (`;`, `/`, `+`, tirets
  séparateurs) et les numéros internationaux. Migration
  `0012_phone_normalization_backfill.sql` : 114 numéros existants normalisés ;
  28 restent invalides dans la source et ne sont pas inventés.
- Villes : migration `0013_location_backfill.sql` rattache 5 fiches isolées à
  la ville la plus proche (rayon 150 km). Les 17 autres fiches désertiques
  gardent `ville_zone_id = NULL` mais ont toutes une région ; l'interface
  affiche désormais la région en repli.
- Bénin : `BJ` est accepté par le schéma de contribution, le formulaire et le
  filtre pays. La latitude minimale du formulaire passe à 6° pour couvrir le
  sud du Bénin. Aucun POI BJ n'est encore importé.
- Vérifications locales : lint, 6 typechecks, 54 tests domaine, 10 i18n,
  58 API, 45 E2E (3 ignorés), build web et sitemaps locaux.
- Production : commit `a3572f1`, Worker `5b6c68c2-1771-45fa-a526-4f9ca39b5ad5`.
  Migrations `0012` et `0013` appliquées après sauvegarde R2
  `d1/upk-20261201T134107Z.sql.gz`. Contrôles : 1 258 téléphones normalisés,
  28 invalides restants, 17 fiches sans ville, 0 sans ville ni région.
- Cache : au moment du contrôle, `https://universpk.com/sitemap.xml` était
  encore servi par l'ancien cache edge (ancien sitemap de 20 Mo, TTL 4 h) ;
  `https://upk.benwahab111.workers.dev/sitemap.xml` et
  `https://universpk.com/sitemap.xml?x=1` servent déjà le nouvel index.
  Purger `/sitemap.xml` ou attendre l'expiration du cache.
- Point non fabriqué : il n'existe toujours pas de table `admin_boundaries`
  ni de polygones officiels chargés. Le pays reste fourni par l'URL ou la
  session ; ne pas remplacer par une bbox ou une invention.

## État au 2026-11-27 (S3, catalogue Sahel)

- Migration `0004_sahel_geo.sql` appliquée en production : pays, coordonnées
  administratives, quartiers, provenance OSM.
- Catalogue : **41 566 lieux** (NE 6 986, ML 22 610, BF 11 962),
  **32 régions**, **162 départements**, **157 communes**, **1 197 villes**,
  **3 340 quartiers**, **16 catégories** avec traductions fr/en/ar.
- Données : 1 244 téléphones, 1 716 adresses, 384 sites web ; 21 785 lieux
  rattachés à un quartier. Aucune donnée inventée : les champs absents restent
  NULL et la provenance est conservée (`source_url`, `osm_tags`).
- Recherche : détection d'intention (quartier, ville, catégorie, nom exact),
  filtrage géographique avant tri, nom exact prioritaire, repli tolérant aux
  fautes, avertissement « aucun nom exact ».
- GPS : `maximumAge: 0` et haute précision ; une recherche ou un changement de
  catégorie rafraîchit la position au lieu de réutiliser une position périmée.
- Sitemap : une URL par fiche avec alternates `hreflang` (41 569 URLs, sous la
  limite de 50 000).
- Seeds : `seed/osm-sahel-2026-11-27.json`,
  `seed/geonames-sahel-2026-11-27.json`,
  `seed/categories-2026-11-27.json` ; import via
  `infra/scripts/import-sahel.py`.
- Sécurité : middleware CSRF TanStack pour les server functions, en-têtes CSP/HSTS.
- Production : version `8e322315` au 27/11/2026. Compte admin `admin@upk.test`
  créé ; mot de passe local ignoré dans `UPK_PROD_ADMIN_PASSWORD` (à faire
  tourner avant ouverture publique). `ADMIN_EMAILS` contient cet e-mail.

## État au 2026-11-22 (S0–S2)

- Monorepo pnpm 12 + Turborepo ; 6 projets ; lint, typecheck et 48 tests verts.
- `packages/domain` (13 tests), `packages/i18n` (5), `packages/api` (24).
- D1 `upk` et `upk-staging` migrées et seedées : 1 546 lieux, 9 catégories.
- Better Auth : route `/api/auth/$`, inscription + `get-session` vérifiées en
  local (workerd) et sur staging.
- Repositories D1 : FTS5, filtres, distance, catégories ; tests sur les
  migrations réelles (`0001_init.sql`).
- POC D1 réelle : SQL p95 ≤ 4,9 ms ; bout-en-bout p95 ≤ 48 ms.
- S1 (première tranche) : `/api/trpc`, recherche SSR (1 546 lieux), filtre
  catégorie, routes `/fr` `/en` `/ar` avec RTL, fiche `/$locale/places/$id`,
  SEO (`hreflang`, sitemap, robots, JSON-LD, Open Graph), carte Leaflet à la
  demande (tuiles OSM) ; Lighthouse desktop/mobile 100/100/100/100.
- S2 (PWA) : manifest, icônes, service worker (assets cache-first, navigation
  network-first, page hors-ligne, 50 pages), stockage persistant, bandeau de
  mise à jour, installation desktop et mobile via `beforeinstallprompt`.
- S2 (contribution) : formulaire + Turnstile + GPS, signalements, file de
  modération, rejet motivé, journal d'audit, rate limiting, pages légales et
  titres de page. Upload R2 actif (bucket privé, proxy Worker) : photos
  optionnelles (3 max, 5 Mo), stockées dans R2, visibles en modération puis
  publiées sur la fiche après validation.
- S2 (accueil) : accueil sans liste initiale ; géolocalisation via bouton
  « Autour de moi » ; tri par distance croissante quand `lat`/`lng` sont
  fournis ; localisation automatique si la permission est déjà accordée ;
  recherche vocale Web Speech API selon `fr-FR`/`en-US`/`ar-SA`.
- Qualité : 22 parcours E2E Playwright, exécutés en desktop et Pixel 5 :
  accueil vide, recherche, catégorie, proximité, refus de position, vocal
  simulé, absence de JavaScript, assistant, photos proposées, confidentialité,
  bandeau d'installation et cache du service worker. `pnpm e2e:prepare`
  prépare la D1 locale ; le test PWA nécessite `E2E_BASE_URL`.
- Staging : `https://upk-staging.benwahab111.workers.dev`, migration `0003`
  appliquée, version `dd213a9d`, compte `admin@upk.test`. Lighthouse mobile
  100/100/100/100, LCP 0,8 s (simulation 3G/2 Go). R2 actif : buckets
  `upk-photos` (production) et `upk-photos-staging`.
- Production : `https://upk.benwahab111.workers.dev`, migration `0003`
  appliquée, version `f76c19c5`. Secrets Worker `BETTER_AUTH_SECRET`,
  `ADMIN_EMAILS`, `RATE_LIMIT_SALT` et `TURNSTILE_SECRET_KEY` définis hors Git.
  R2 `upk-photos` et auth vérifiés. En-têtes de sécurité (CSP, HSTS, nosniff,
  frame-ancestors) servis par `apps/web/src/start.ts` ; Workers Logs activés.
  Sauvegardes D1 dans `upk-backups` (préfixe `d1/`, rétention 90 jours).
  Turnstile utilise encore la clé de test : la remplacer avant l'ouverture
  publique.
- Reste : Turnstile réel, domaine personnalisé et Sentry avant ouverture
  publique ; automatiser `pnpm backup:d1` ; fin du durcissement PWA mobile
  (T3.2, T3.4, T3.7/T3.8). Expo/TWA reste différé en v1.1 (ADR-008) ;
  `apps/mobile` est un emplacement réservé.

### Pièges vérifiés

- Le secret Cloudflare est enregistré sous `CLOUDFARE_API_TOKEN` (coquille) ;
  Wrangler attend `CLOUDFLARE_API_TOKEN`. Faire
  `export CLOUDFLARE_API_TOKEN="$CLOUDFARE_API_TOKEN"` avant toute commande
  distante.
- `pnpm dev` lit `apps/web/.dev.vars` ; `wrangler dev --config
infra/wrangler.toml` lit `infra/.dev.vars`. Garder les deux identiques.
- Modération : `ADMIN_EMAILS` doit contenir l'e-mail exact du compte ;
  `moderation.me` renvoie `isAdmin`. En production c'est un secret Worker
  (`wrangler secret put`), pas une variable de `wrangler.toml`. `approve` passe le lieu à `valide` +
  `verifie` ; sans cela il reste invisible en recherche.
- Audit : la colonne du journal est `action` (pas `cle`).
- R2 : si `/api/uploads` ou `/api/photos/*` renvoie 503, vérifier le binding
  `PHOTOS` dans `dist/server/wrangler.json` et l'existence du bucket.
- Titres de page : `useDocumentTitle` pour les navigations client ; le `head`
  SSR reste la source pour le premier chargement.
- Build SEO : `SITE_URL=https://...` fige les canoniques, `hreflang` et
  Open Graph en URLs absolues ; sans elle, elles restent relatives.
- Carte : importer Leaflet uniquement via `createClientOnlyFn` + `lazy` dans
  un fichier `.client.tsx` ; les tuiles OSM exigent l'attribution.
- PWA : incrémenter `VERSION` dans `apps/web/public/sw.js` à chaque changement
  de cache ; le SW attend `SKIP_WAITING` pour le bandeau « Recharger ».
- PWA/GPS : les navigations avec `q`, `category`, `lat`, `lng` ou `radius`
  sont réseau uniquement et ne doivent jamais être mises en cache ni réutilisées
  hors connexion ; la stratégie actuelle est couverte par `e2e/pwa.spec.ts`.
- Recherche sans JavaScript : le formulaire GET conserve la requête dans l’URL et le champ, mais le serveur ne renvoie aucun résultat. Les coordonnées URL ne prouvent pas le GPS ; aucun résultat n’est affiché sans position fraîche vérifiée côté navigateur.
- GPS : si l’API Permissions signale `prompt` ou `denied` après révocation en cours de session, invalider la position GPS locale ; ne jamais continuer à afficher des résultats sur la seule base d’une autorisation mémorisée.
- **Note historique obsolète :** les anciennes commandes `--env staging` et
  `CLOUDFLARE_ENV=staging` ne doivent plus être utilisées. Elles appartenaient
  à une ancienne configuration ; UPK n'a plus qu'un seul environnement distant
  de production (`upk`). Ne jamais tenter de recréer un staging.
- Le seed ne doit pas contenir `BEGIN`/`COMMIT` : D1 les refuse.
- L’ancien identifiant D1 `upk-staging` ci-dessus est historique et retiré ; ne jamais l’utiliser ni recréer cette base.
- `seed:sql` utilise `node --experimental-strip-types`.

## Notes d'environnement

- pnpm 12 doit être installé avec son binaire natif (scripts d'installation
  autorisés), sinon Turborepo échoue avec `Exec format error`.
- `apps/web/src/routeTree.gen.ts` est généré par TanStack Start ; il est
  versionné pour que le typecheck fonctionne sur un clone neuf.

## Documentation

- `docs/CAHIER_DES_CHARGES.md` — périmètre, exigences, critères d'acceptation.
- `docs/ARCHITECTURE.md` — choix techniques, ADR, schémas.
- `docs/PLAN_DE_TRAVAIL.md` — sprints, jalons, checklists.
- `docs/RUNBOOK.md` — procédures local, production, migrations, secrets, incidents.
- `docs/OVERTURE-AUDIT.md` — comparaison Overture/OSM, chiffres, limites et règles d'intégration.
- `seed/` — OpenStreetMap (ODbL) et GeoNames (CC BY 4.0), catalogue Sahel
  (41 558 dans le seed, 41 592 en production après Overture) + snapshot
  historique de Niamey.

## État au 2026-11-28 (audit Overture)

- Audit de couverture lecture seule : `python3 infra/scripts/audit-overture-coverage.py`
  (DuckDB, workflow `.github/workflows/audit-overture.yml`).
- Audit de classement et import : `python3 infra/scripts/audit-overture.py` puis
  `python3 infra/scripts/import-overture.py`.
- 1 136 candidats Overture (`2026-11-18.0`) : 26 `VALIDATED_NEW`,
  16 `VALIDATED_ENRICHMENT`, 34 `DUPLICATE_OSM`, 2 `DUPLICATE_OVERTURE`,
  913 `NEEDS_REVIEW`, 128 `NOT_RELEVANT`, 11 `INVALID_LOCATION`,
  6 `REJECTED`.
- Les CSV Overture ne contiennent **aucun identifiant GERS** : les
  identifiants UPK sont déterministes (`overture_<sha1>`). Ne pas déduire un
  doublon du seul score de confiance ni de la seule proximité (centroïdes
  partagés).
- Les 26 nouveaux lieux ont une page officielle accessible ; ce n'est pas une
  validation terrain. Les 913 autres ne doivent pas être importés sans revue.
- Intégration exécutée sur `upk` le 2026-11-28 après sauvegarde D1 :
  **41 592** lieux, **26** `source='overture'`, **16** `source='osm+overture'`.
  Journal : `docs/overture/production-integration.json`.
- `docs/overture/import-new.sql` et `enrich-osm.sql` restent idempotents et
  ont été testés sur SQLite temporaire avant l’exécution production.
- Workflow `.github/workflows/overture-audit.yml` : audit + vérification de
  reproductibilité, aucun déploiement.
- Compteurs : 41 558 dans le seed, 41 566 avant import (+8 contributions),
  41 592 après import (+26 Overture). Le staging n'existe plus ; les SHA de
  production `ca7af247` / `8e322315` sont historiques, le déploiement est
  automatique après une CI verte sur `main`.

## Interdits

- Secrets dans le dépôt.
- Modification d'une migration déjà appliquée.
- Réécriture de l'historique Git.

- Assistant : ne pas redéclarer `Window.SpeechRecognition` dans plusieurs
  fichiers ; `apps/web/src/lib/speech.ts` utilise un type local, `voice-search`
  garde le sien. Deux déclarations globales incompatibles cassent le typecheck.
- Assistant : les tests E2E doivent attendre `networkidle` avant de cliquer le
  bouton flottant, sinon le clic précède l'hydratation React.
- Assistant : `localStorage` est utilisé uniquement pour les préférences
  (`upk-assistant-greeting`, `upk-assistant-language`) ; aucun transcript ni
  audio n'est stocké par UPK.


## Environnements Cloudflare

- Un seul environnement distant est autorisé : production (`upk`).
- Ne jamais ajouter `[env.staging]`, `CLOUDFLARE_ENV=staging`, `--env staging`, un Worker `upk-staging`, une base `upk-staging` ou un bucket `upk-photos-staging`.
- Les tests automatisés et fonctionnels se font en local. Toute vérification distante se fait sur `upk`, avec précaution et sans données destructives.
- L'ancien staging a été retiré ; ne pas le recréer.

## Consignes de continuité pour les IA

- **Lire obligatoirement `docs/AI_HANDOFF.md` avant toute modification.** Ce document contient les décisions métier à préserver, l'état des corrections récentes et les contrôles à effectuer.
- Aucune IA ne doit annuler, contourner, réinterpréter ou remplacer une règle métier validée sans demande explicite du propriétaire.
- Ne pas modifier un comportement existant simplement parce qu'une ancienne documentation, un test ancien ou une préférence technique suggère autre chose. Vérifier le code courant et les décisions les plus récentes.
- En cas de contradiction ou d'incertitude : ne pas modifier le comportement ; demander au propriétaire.
- Toute modification doit être ciblée, testée et documentée dans le même travail. Ne jamais affaiblir un test pour faire passer la CI.
- Le déploiement automatique après CI verte sur le commit exact de `main` est intentionnel et autorisé ; ne pas le désactiver.


- Recherche produits publique : `/api/public-product-search` doit garder son quota IP hachée (120/minute) via `getRateLimitRepository`. Toute nouvelle route de recherche publique doit appliquer sa propre limitation et ne pas dépendre uniquement du quota tRPC.

## État au 2026-12-17 (refonte des tableaux de bord)

- Système visuel partagé : `apps/web/src/components/dashboard/{icons,ui,shell}.tsx`.
  `DashboardShell` fournit la barre latérale repliable, le tiroir mobile et la
  navigation filtrée par rôle ; `admin-sidebar.tsx` (`AdminShell`) en est un
  wrapper qui conserve les conditions de permission existantes.
- Pages refondues : modération, analytique, administrateurs délégués,
  supervision, comptes professionnels, espace délégué, espace
  modérateur/superviseur et espace professionnel.
- Aucune règle métier, permission, migration, API ou authentification modifiée.
  Aucune donnée fictive ajoutée ; les indicateurs viennent des API existantes.
- Vérifications : `pnpm lint`, `pnpm typecheck`, `pnpm test` et `pnpm build`
  verts. Vérification visuelle E2E non exécutée (session Cloudflare distante
  requise par `pnpm dev`) ; à refaire après autorisation, en desktop, mobile et
  arabe.

## Règle impérative — proposer un nouveau lieu (décision du propriétaire, 2026-12-22)
- La personne doit être physiquement présente sur le lieu et capturer la position GPS réelle de son appareil au moment de la proposition.
- Précision GPS obligatoire : 50 mètres maximum. Si la précision dépasse 50 m, la soumission est bloquée.
- Il est strictement interdit de choisir, placer, déplacer ou corriger manuellement un point sur une carte pour créer une contribution. Aucun marqueur déplaçable, sélecteur de point, saisie libre de coordonnées ou remplacement par une position approximative ne doit être proposé.
- La carte sert uniquement à consulter/visualiser les lieux ; elle ne sert jamais à définir l'emplacement d'une nouvelle contribution.
- Toute ancienne consigne qui suggère le contraire est obsolète et doit être supprimée ou corrigée. Ne pas modifier cette règle sans accord explicite du propriétaire.


## Comptes professionnels — inscription et contrôle continu (décision du propriétaire, 2026-12-22)

- L'inscription d'un compte professionnel ne nécessite aucune approbation préalable : le compte est accepté et son espace professionnel est accessible dès la fin de l'inscription.
- Le dashboard présente les modules correspondant aux choix et au type d'activité déclarés ; ne pas afficher des modules métier sans rapport avec le profil.
- Tous les comptes professionnels doivent être consultables dans l'administration, avec leur état, les signalements associés et leur historique.
- États de gestion : actif, en alerte, suspendu. La suppression est une action administrative distincte, explicite et journalisée.
- Les signalements répétés ou sérieux (produit non conforme, établissement/lieu non conforme, informations trompeuses ou autre manquement) peuvent faire passer le compte en alerte. Un seuil de déclenchement automatique n'est pas fixé ici : ne pas en inventer.
- Un signalement, même multiple, ne suspend ni ne supprime automatiquement un compte. L'administration examine les éléments et prend une décision motivée.
- En cas de suspension, le professionnel conserve un accès restreint à son dashboard pour voir le motif, répondre aux signalements et demander un réexamen ; les fonctionnalités publiques et commerciales sont suspendues pendant la mesure.
- Toute décision d'alerte, suspension, rétablissement ou suppression doit être traçable dans le journal d'administration. La suppression ne doit pas être confondue avec une suspension.
- Cette décision remplace toute règle antérieure exigeant l'approbation du Super Administrateur avant l'activation d'un espace professionnel. Elle ne vaut pas autorisation de modifier le code ou de déployer sans demande explicite distincte.


### Réponses aux signalements et demandes de réexamen
- Le professionnel consulte les signalements liés à ses lieux, leur motif, leur description et leur état de traitement depuis son tableau de bord.
- Il peut transmettre une réponse écrite ou demander formellement un réexamen, y compris lorsque son compte est suspendu.
- Les réponses et demandes de réexamen sont historisées séparément des signalements ; elles ne ferment ni ne modifient automatiquement le signalement.
- L’administration doit consulter ces éléments avant toute décision. Un signalement, une réponse ou une demande de réexamen ne déclenche jamais automatiquement une suspension ou une suppression.


## Règles d'accès modération/supervision — référence (2026-12-23)

- L'approbation d'un compte créé via « Création de compte modération » n'attribue aucun rôle ni tâche. Sans responsabilité attribuée, son espace affiche uniquement « Prochaine tâche à venir ».
- L'« Espace superviseur » est réservé exclusivement aux comptes ayant reçu explicitement le rôle superviseur du Super Admin. Un modérateur simple n'y accède pas.
- Un modérateur simple ne voit aucun lieu par défaut : uniquement les lieux explicitement affectés à son compte par le Super Admin ou un superviseur. Sans affectation, aucun lieu ni lien vers la file globale « Lieux à vérifier ».
- Le rôle superviseur et l'affectation des lieux sont distincts. Le superviseur conserve ses fonctions de gestion des territoires, de l'équipe et des missions.
- Toute nouvelle route/API doit faire respecter ces restrictions côté serveur ; ne pas se contenter de masquer l'interface.


### Séparation stricte des responsabilités de modération (2026-12-23)
- Un compte créé via « Création de compte modération » n'est pas automatiquement un modérateur de lieux après approbation.
- Seul un compte auquel la responsabilité explicite « Modération des lieux » (`moderation:write`) est attribuée peut figurer dans les listes de modérateurs de lieux, recevoir une affectation directe ou être membre d'une équipe de modération.
- Un compte affecté à une autre responsabilité (gestion des comptes, publicité et partenaires, traitement des signalements, gestion des professionnels ou contenu) ne doit jamais apparaître dans ces listes ni recevoir de lieux du seul fait qu'il possède un compte de modération.
- Le rôle de superviseur est distinct : il est accordé explicitement dans la supervision et n'est pas assimilé à un modérateur simple.
- Lorsqu'on retire la responsabilité « Modération des lieux » ou qu'on la remplace par une autre responsabilité, les affectations directes et missions actives de modération sont clôturées, et le compte est retiré de l'équipe de modération.
- Ces règles doivent être appliquées côté serveur dans les listes, les affectations et les accès, pas seulement masquées dans l'interface.
