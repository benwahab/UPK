# UPK — Votre guide local

Moteur de recherche local et annuaire d'établissements pour le Sahel : Niger.

- **Web et mobile** : TanStack Start (SSR, PWA installable desktop + mobile) sur Cloudflare Workers.
- **Play Store** : différé en v1.1 (TWA ou Expo selon besoin natif).
- **Langues** : français, anglais, arabe (RTL).

## Structure

```
apps/web        application web (SSR + PWA desktop + mobile)
apps/mobile     prévu v1.1 (Expo, si besoin natif)
packages/       domaine, API, base, i18n, UI
infra/          Wrangler, scripts de seed
docs/           cahier des charges, architecture, plan de travail et modèle économique
seed/           OpenStreetMap (ODbL) et GeoNames (CC BY 4.0)
```

## Commandes

```
pnpm install
pnpm dev
pnpm typecheck
pnpm test
pnpm build
pnpm lint
pnpm seed:sql > /tmp/seed.sql
```

### Base D1 locale

```
pnpm -C apps/web exec wrangler d1 migrations apply upk --local \
  --config ../../infra/wrangler.toml --persist-to .wrangler/state -y
pnpm -C apps/web exec wrangler d1 execute upk --local \
  --config ../../infra/wrangler.toml --persist-to .wrangler/state \
  --file=/tmp/seed.sql
```

Les secrets locaux (`BETTER_AUTH_SECRET`, `TURNSTILE_SECRET_KEY`,
`ADMIN_EMAILS`, `RATE_LIMIT_SALT`) se placent dans `apps/web/.dev.vars` pour
`pnpm dev`, et dans `infra/.dev.vars` pour un `wrangler dev` lancé avec
`infra/wrangler.toml`. Garder les deux fichiers identiques ; ils sont ignorés
par Git. L'état D1 local est dans `apps/web/.wrangler/state`.

### Environnement Cloudflare

UPK utilise un seul environnement distant : le Worker de production `upk`, avec la base D1 `upk` et le bucket R2 `upk-photos`. Aucun environnement staging ne doit être configuré ou redéployé. Les tests se font en local, puis sur la production selon une procédure de validation contrôlée.

## Règles

Un seul dépôt, une seule branche `main`. Aucun tag, aucune branche, aucune PR.
Voir `AGENTS.md`, puis lire impérativement `docs/AI_HANDOFF.md` avant toute intervention d'une IA ; consulter les documents spécialisés dans `docs/`. Le modèle économique, les quotas multi-boutiques, la facturation et les paiements sont spécifiés dans `docs/MODELE_ECONOMIQUE_FACTURATION.md`.


## Modèle économique et tarifs professionnels

La grille tarifaire approuvée est documentée dans [`docs/GRILLE_TARIFAIRE_UPK.md`](docs/GRILLE_TARIFAIRE_UPK.md). Le cahier complet et l'audit d'intégration sont dans `docs/MODELE_ECONOMIQUE_FACTURATION.md` et `docs/AUDIT_ECART_MODELE_ECONOMIQUE.md`. Ces documents décrivent les règles cibles ; ils ne signifient pas que la facturation ou les quotas sont déjà implémentés.


### Pilotage des tarifs depuis le Super Admin

Le plan pour administrer les formules, prix, quotas et règles commerciales depuis le dashboard Super Admin est décrit dans [`docs/PLAN_PILOTAGE_COMMERCIAL_SUPER_ADMIN.md`](docs/PLAN_PILOTAGE_COMMERCIAL_SUPER_ADMIN.md). Il s'agit d'un plan d'intégration, pas d'une fonctionnalité déjà disponible.
