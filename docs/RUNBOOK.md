# Runbook UPK

Procédures vérifiées au sprint 0 (2026-11-22).

## 1. Prérequis

- Node >= 22, pnpm 12.21.0 (`corepack enable`).
- `CLOUDFLARE_API_TOKEN` avec droits Workers, D1 et R2.
- Compte Cloudflare du propriétaire (adresse communiquée hors dépôt).

## 2. Développement local

```bash
pnpm install
pnpm seed:sql > /tmp/seed.sql
pnpm -C apps/web exec wrangler d1 migrations apply upk --local \
  --config ../../infra/wrangler.toml --persist-to .wrangler/state -y
pnpm -C apps/web exec wrangler d1 execute upk --local \
  --config ../../infra/wrangler.toml --persist-to .wrangler/state \
  --file=/tmp/seed.sql
printf 'BETTER_AUTH_SECRET=%s\n' "$(openssl rand -hex 32)" > apps/web/.dev.vars
cp apps/web/.dev.vars infra/.dev.vars
pnpm dev
```

- `pnpm dev` (plugin Cloudflare) lit `apps/web/.dev.vars` ; un
  `wrangler dev --config infra/wrangler.toml` lit `infra/.dev.vars`. Garder
  les deux identiques.
- Ajouter aussi `TURNSTILE_SECRET_KEY` (clé de test `1x000…AA` en local),
  `ADMIN_EMAILS` et `RATE_LIMIT_SALT` dans les deux fichiers.
- L'état D1 local est `apps/web/.wrangler/state`.
- `/api/poc` est une ancienne route de mesure ; elle ne fait pas partie des parcours de production.
- Vérifier : `curl http://127.0.0.1:8787/` renvoie 200 ; inscription via
  `POST /api/auth/sign-up/email`.

## 2 bis. PWA et carte

- Le service worker utilise un cache réseau uniquement pour les navigations contenant
  `q`, `category`, `lat`, `lng` ou `radius` : aucune page de recherche GPS
  ne doit être mise en cache ou réutilisée hors connexion.
- Après une modification de stratégie de cache, incrémenter `VERSION` dans
  `apps/web/public/sw.js` (actuellement `upk-v12`) afin de supprimer les
  anciens caches à l'activation.

- Incrémenter `VERSION` dans `apps/web/public/sw.js` à chaque déploiement qui
  change le cache, puis vérifier `/sw.js`, `/manifest.webmanifest` et `/offline`.
- Le bandeau « Recharger » apparaît quand un nouveau service worker attend ;
  il envoie `SKIP_WAITING` puis recharge la page.
- La carte Leaflet est chargée au clic ; les tuiles OSM doivent garder leur
  attribution.

## 2 ter. Contribution, signalements et modération

- `ADMIN_EMAILS` liste les comptes modérateurs (séparés par des virgules).
  En local : `admin@upk.test` ; le mot de passe temporaire est dans
  `UPK_PROD_ADMIN_PASSWORD` (fichier local, jamais versionné).
- `TURNSTILE_SECRET_KEY` et `VITE_TURNSTILE_SITE_KEY` utilisent les clés de
  test Cloudflare en local. La production initiale utilise aussi les
  clés de test pour l'instant : les remplacer avant l'ouverture publique.
- En-têtes de sécurité : `apps/web/src/start.ts` ajoute CSP, HSTS, nosniff,
  `frame-ancestors 'none'`, `Referrer-Policy` et `Permissions-Policy`. La CSP
  autorise Turnstile (`challenges.cloudflare.com`) et les tuiles OSM.
- Workers Logs : `[observability] enabled = true` dans `infra/wrangler.toml`
  (production uniquement). Sentry n'est pas encore branché.
- Parcours de vérification :
  1. `/fr/contribuer` : soumettre un lieu. Il reste invisible en recherche.
  2. Se connecter avec un compte de `ADMIN_EMAILS`, puis ouvrir
     `/fr/admin/moderation` : approuver ou rejeter avec un motif.
  3. Rechercher le lieu : il apparaît avec `verifie: true` après approbation.
  4. Sur la fiche, ouvrir « Signaler une erreur », envoyer un signalement, puis
     le traiter dans la section « Signalements » de l'admin.
- Journal d'audit (colonne `action`, pas `cle`) :
  ```bash
  pnpm -C apps/web exec wrangler d1 execute upk --local \
    --config ../../infra/wrangler.toml --persist-to .wrangler/state \
    --command "SELECT action, resultat, cible_id, created_at FROM journal_admin ORDER BY created_at DESC LIMIT 10"
  ```
- R2 est actif : bucket privé `upk-photos` en production, binding `PHOTOS`. Le formulaire propose
  jusqu'à 3 photos (JPEG/PNG/WebP, 5 Mo max). Vérifier après déploiement :
  `wrangler r2 bucket list`, puis un upload depuis `/fr/contribuer` et un
  `GET /api/photos/places/...` qui renvoie l'image en 200.

## 2 quater. Tests E2E Playwright

```bash
pnpm e2e:prepare                 # migrations + seed D1 locale
pnpm exec playwright install chromium
PLAYWRIGHT_CHROMIUM_PATH=/usr/bin/chromium pnpm e2e   # si Chromium système
pnpm e2e                         # sinon navigateur Playwright
```

- `pnpm e2e` démarre Vite sur `127.0.0.1:5173` et prépare la D1 locale.
- Pour tester un déploiement existant :
  `E2E_BASE_URL=https://universpk.com pnpm e2e`.
- 22 parcours : accueil vide, recherche, catégorie, proximité, refus de
  position, vocal simulé, assistant (accueil matin/soir, autoplay bloqué,
  langue, correction, questions complémentaires, lieu introuvable), absence de
  JavaScript, photos proposées, confidentialité, bandeau d'installation mobile
  et cache du service worker. Les projets `chromium` et `mobile-chrome`
  (Pixel 5) sont exécutés.
- `pnpm e2e --project=mobile-chrome` ne lance que le mobile.
- Le test PWA est ignoré sans `E2E_BASE_URL` ; il vérifie le cache `upk-v12-pages`.
  Le workflow CI ne définit pas `E2E_BASE_URL` : ce contrôle PWA n'est donc pas
  exécuté par la CI standard. Pour le lancer, cibler explicitement le site
  déployé avec `E2E_BASE_URL=https://universpk.com pnpm e2e`.
- En CI, le workflow installe Chromium puis exécute `pnpm e2e` ; les tests
  conditionnés par `E2E_BASE_URL` restent ignorés.

## 3. Environnement distant unique

UPK ne dispose que d'un seul environnement Cloudflare distant : le Worker `upk`, la base D1 `upk` et le bucket R2 `upk-photos`. Les tests automatisés se font en local. Ne jamais définir `CLOUDFLARE_ENV=staging`, utiliser `--env staging` ou recréer des ressources `upk-staging`.

## 4. Migrations D1

```bash
# local
pnpm -C apps/web exec wrangler d1 migrations apply upk --local \
  --config ../../infra/wrangler.toml --persist-to .wrangler/state -y


# production
pnpm -C apps/web exec wrangler d1 migrations apply upk --remote \
  --config ../../infra/wrangler.toml -y
```

- Migrations additives uniquement ; ne jamais modifier une migration appliquée.
- `d1 execute` refuse `BEGIN`/`COMMIT` : le seed n'en contient pas.
- **État de production vérifié le 2026-12-03 via `d1_migrations` :**
  dernière migration appliquée `0024_product_stock_search.sql` (id 26,
  appliquée le 2026-12-02 à 22:00:26). La migration du mode maintenance est
  `0025_maintenance_mode.sql` et n'est pas encore appliquée. La table
  `site_maintenance` n'existe donc pas encore en production.
- Le workflow `.github/workflows/deploy-production.yml` vérifie les migrations
  distantes et bloque le déploiement s'il en reste à appliquer. Après sauvegarde
  D1, appliquer la migration en production, puis laisser le déploiement du
  commit validé par CI se dérouler. Ne pas modifier ni renommer une migration
  déjà présente dans `d1_migrations`.

## 4 bis. Mode maintenance

Le panneau « Mode maintenance » se trouve dans le dashboard Super Admin,
route `/$locale/admin/moderation`. Il permet d'activer ou de désactiver le
mode global. L'état est stocké dans `site_maintenance` et chaque changement
est inscrit dans `journal_admin`.

**Prérequis production :** la migration `0025_maintenance_mode.sql` doit être
appliquée. Au contrôle du 2026-12-03, elle était encore en attente et la table
`site_maintenance` était absente de D1 production. Ne pas annoncer la
fonctionnalité comme active en production avant migration et déploiement.

Après application et déploiement, vérifier :
1. Un visiteur reçoit la page localisée (FR/EN/AR) avec HTTP 503 et
   `Cache-Control: no-store`.
2. Les routes `/api/*` hors `/api/auth/*` renvoient HTTP 503.
3. Les ressources statiques et la page de connexion restent accessibles.
4. Le Super Administrateur avec e-mail vérifié présent dans `ADMIN_EMAILS`
   garde l'accès au dashboard.
5. L'activation et la désactivation créent chacune une entrée dans
   `journal_admin`; après désactivation, le site public redevient accessible.

La page n'affiche pas de compte à rebours : aucune heure de retour n'est
inventée. Le mode ne se désactive pas automatiquement.

## 5. Catalogue Sahel

```bash
python3 infra/scripts/import-sahel.py --out /tmp/upk-sahel-sql
for file in /tmp/upk-sahel-sql/*.sql; do
  pnpm -C apps/web exec wrangler d1 execute upk --remote \
    --config ../../infra/wrangler.toml --file="$file" -y
done
```

- 41 566 lieux avant Overture (41 592 après l’intégration), 1 197 villes,
  3 340 quartiers, 16 catégories ; inserts idempotents
  (`ON CONFLICT ... DO UPDATE`).
- Vérifier après Overture : `SELECT COUNT(*) FROM places` = 41 592 ;
  `places_fts` = 41 592.
- Sauvegarder avant et après : `bash infra/scripts/backup-d1.sh`.

## 5 bis. Intégration Overture contrôlée

L’audit Overture a été exécuté en production le **2026-11-28** après sauvegarde
D1. État vérifié : **41 592** lieux, **26** `source='overture'`, **16**
`source='osm+overture'`, **41 592** entrées FTS. Journal :
`docs/overture/production-integration.json`.

```bash
python3 infra/scripts/audit-overture.py
python3 infra/scripts/import-overture.py
```

Fichiers produits dans `docs/overture/` : `validated-new.csv` (26 lieux),
`enrichments-osm.csv` (16 fiches), `import-new.sql`, `enrich-osm.sql`,
`rollback-new.sql` et `import-manifest.json`.

Procédure :

1. `pnpm backup:d1` et noter le bookmark Time Travel.
2. Vérifier `SELECT COUNT(*) FROM places` et `SELECT COUNT(*) FROM categories`
   en production ; l’état attendu après intégration est 41 592 lieux et
   16 catégories.
3. Exécuter `import-new.sql`, vérifier 26 lignes `source='overture'`.
4. Exécuter `enrich-osm.sql`, vérifier 16 lignes `source='osm+overture'`.
5. Tester les recherches, le sitemap et les E2E.
6. En cas d’échec : `rollback-new.sql` pour les nouveaux lieux ; D1 Time
   Travel ou sauvegarde pour les enrichissements.

Ne pas importer les 913 `NEEDS_REVIEW` sans revue humaine. Les 26 nouveaux
lieux ont une page officielle accessible, pas une validation terrain.

## 6. Secrets

| Nom                                        | Où                                             | Usage                                     |
| ------------------------------------------ | ---------------------------------------------- | ----------------------------------------- |
| `BETTER_AUTH_SECRET`                       | Worker de production                           | Signature des sessions                    |
| `TURNSTILE_SECRET_KEY`                     | Worker de production                           | Anti-abus formulaires                     |
| `RATE_LIMIT_SALT`                          | Worker production                              | Hachage des IP du rate limit              |
| `ADMIN_EMAILS`                             | Secret Worker en production, variable en local | Comptes modérateurs                       |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Hors Worker                                    | Non utilisés : le binding `PHOTOS` suffit |

`wrangler secret put <NOM> --name <worker>` ; jamais dans Git, jamais dans un
`.dev.vars` versionné.

## 7. Déploiement production (M5)

Dernier état historique documenté (2026-11-28 ; à revalider avant toute
opération) : production sur
`https://universpk.com`, migrations `0003` et `0004` appliquées,
catalogue Sahel et Overture importés, en-têtes de sécurité, CSRF et Workers
Logs actifs. Le déploiement est automatique après une CI verte sur `main` ; la
procédure manuelle ci-dessous reste le recours d’urgence. L'assistant vocal et la recherche intelligente sont
déployés ; les 10 parcours E2E de l'assistant passent aussi contre la
production. Turnstile utilise encore la clé de test : à remplacer
avant l'ouverture publique.

1. `BETTER_AUTH_URL` vaut `https://universpk.com` dans
   `infra/wrangler.toml`.
2. `SITE_URL=https://universpk.com VITE_TURNSTILE_SITE_KEY=<clé> \
pnpm --filter @upk/web build` (config production par défaut).
3. Définir les secrets Worker :
   `wrangler secret put BETTER_AUTH_SECRET --name upk`,
   `wrangler secret put ADMIN_EMAILS --name upk`,
   `wrangler secret put RATE_LIMIT_SALT --name upk`,
   `wrangler secret put TURNSTILE_SECRET_KEY --name upk`.
4. Appliquer les migrations :
   `wrangler d1 migrations apply upk --remote --config ../../infra/wrangler.toml`.
5. `pnpm -C apps/web exec wrangler deploy`.
6. Vérifier `/`, `/api/auth/get-session`, une recherche, puis le parcours
   contribution → modération → recherche et un signalement.
7. Remplacer la clé Turnstile de test par une clé réelle avant l'ouverture
   publique, puis reconstruire et redéployer.

## 7 bis. Sauvegarde et restauration D1

- Le workflow `.github/workflows/backup-d1.yml` conserve sa sauvegarde quotidienne à 02:30 UTC.
- `pnpm backup:d1` produit trois artefacts dans le bucket privé `upk-backups`, sous `d1/` :
  - `upk-<UTC>.sql.gz` : archive SQLite complète avec FTS5 (`sqlite3_cli_only`), destinée à la conservation et à une restauration SQLite locale.
  - `upk-<UTC>.d1.sql.gz` : export D1 réimportable, composé de toutes les tables ordinaires. Le script inventorie les tables en lecture seule et exclut les tables virtuelles ainsi que leurs tables internes FTS5.
  - `upk-<UTC>.restore-fts.sql` : recrée `places_fts`, ses déclencheurs et reconstruit l'index depuis `places` après import du dump D1.
- Chaque artefact possède un fichier SHA-256. Le workflow retélécharge chaque objet depuis R2 et vérifie son empreinte avant de réussir.
- **Restauration logique D1** (opération destructive, uniquement après décision explicite et avec une sauvegarde récente) :
  1. Télécharger `<UTC>.d1.sql.gz` et son checksum depuis `r2://upk-backups/d1/`, vérifier SHA-256 puis décompresser.
  2. Importer le SQL dans la base D1 cible avec `wrangler d1 execute <base> --remote --file=<dump.sql> --config infra/wrangler.toml`. Pour une restauration complète, la cible doit être vide ou avoir été préalablement restaurée selon une procédure approuvée ; ne pas exécuter sur la production sans autorisation.
  3. Télécharger `<UTC>.restore-fts.sql`, vérifier son checksum, puis l'exécuter après l'import avec `wrangler d1 execute <base> --remote --file=<restore-fts.sql> --config infra/wrangler.toml`.
  4. Vérifier les migrations, les tables métier, le nombre de lieux et la recherche FTS avant de remettre la base en service.
- Le dump `sqlite3_cli_only` complet n'est **pas** importable dans D1. Ne pas l'utiliser pour une restauration D1.
- Restauration point-in-time Cloudflare Time Travel : consulter `wrangler d1 time-travel info` puis suivre la procédure Cloudflare. C'est une opération destructive, à ne faire qu'avec autorisation explicite.
- Rétention R2 : règle `backup-90d` sur le préfixe `d1/` (expiration après 90 jours).

## 8. Retour arrière

- Code : `git revert <sha>`, rebuild, redéploiement.
- Base : migrations additives ; corriger par une nouvelle migration.
- Worker : `wrangler versions` puis `wrangler rollback` si nécessaire.

## 9. Incidents connus

- **500 `HTTPError` sur `/api/auth/*`** : `BETTER_AUTH_SECRET` absent →
  `wrangler secret put`.
- **`no such table: places_fts`** : mauvaise base locale ou migrations non appliquées ; vérifier
  `dist/server/wrangler.json` (`name`, `d1_databases`).
- **`BEGIN`/`COMMIT` refusés par D1** : retirer du SQL.
- **`/api/poc` 404** : `APP_ENV=production` ; route de diagnostic désactivée en production.
- **`moderation.me` renvoie `isAdmin: false`** : l'e-mail du compte n'est pas
  exactement dans `ADMIN_EMAILS` ou n'est pas vérifié ; recréer la session
  après correction.
- **Contribution invisible en recherche** : `statut_publication` vaut encore
  `en_attente` ; l'approuver dans `/fr/admin/moderation`.
- **Turnstile refusé** : `TURNSTILE_SECRET_KEY` et `VITE_TURNSTILE_SITE_KEY`
  doivent appartenir au même mode (test ou réel).
- **`/api/uploads` ou `/api/photos/*` en 503** : binding `PHOTOS` absent du
  Worker déployé ou bucket supprimé ; vérifier `dist/server/wrangler.json` et
  `wrangler r2 bucket list`.
- **Assistant silencieux** : le navigateur peut bloquer l'autoplay ; toucher
  « Activer la voix ». Vérifier aussi que le volume et la voix système de la
  langue choisie sont disponibles. La saisie écrite reste le repli.
- **Micro indisponible** : `SpeechRecognition` n'existe pas sur tous les
  navigateurs (surtout iOS) ; utiliser le champ texte. Pour le haoussa et le
  zarma, la qualité dépend des voix installées et doit être validée sur
  appareil réel.
- **Salutation à la mauvaise heure** : l'heure vient du fuseau de l'appareil,
  pas du serveur ; vérifier le réglage automatique de l'heure sur le téléphone.

## 10. Checklist avant déploiement

- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` verts.
- [ ] Migrations appliquées à la base cible.
- [ ] `BETTER_AUTH_URL` correct.
- [ ] `BETTER_AUTH_SECRET` présent.
- [ ] Recherche « pharmacie » et « صيدلية » OK.
- [ ] `ADMIN_EMAILS` contient le compte de modération et `moderation.me`
      renvoie `isAdmin: true`.
- [ ] `TURNSTILE_SECRET_KEY` réel en production (pas la clé de test).
- [ ] Contribution → approbation → recherche → signalement vérifiés.
- [ ] `/api/poc` absent ou 404 en production.
