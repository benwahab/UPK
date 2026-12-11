#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

if command -v pnpm >/dev/null 2>&1; then
  PNPM=(pnpm)
else
  PNPM=(corepack pnpm)
fi

for command in gzip sha256sum mktemp; do
  command -v "$command" >/dev/null 2>&1 || {
    echo "Erreur : commande requise absente : $command" >&2
    exit 1
  }
done

if [[ -z "${CLOUDFLARE_API_TOKEN:-}" ]]; then
  if [[ -n "${CLOUDFARE_API_TOKEN:-}" ]]; then
    export CLOUDFLARE_API_TOKEN="$CLOUDFARE_API_TOKEN"
  else
    echo "Erreur : CLOUDFLARE_API_TOKEN manquant." >&2
    exit 1
  fi
fi

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BASE="upk-$STAMP"
BUCKET="upk-backups"
KEY="d1/$BASE.sql.gz"
CONFIG="../../infra/wrangler.toml"
TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/upk-backup.XXXXXX")"

cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

SQL="$TMP_DIR/$BASE.sql"
GZ="$TMP_DIR/$BASE.sql.gz"
CHECKSUM="$GZ.sha256"
DOWNLOADED="$TMP_DIR/verify"
mkdir -p "$DOWNLOADED"

echo "Export de la base D1 UPK..."
"${PNPM[@]}" -C apps/web exec wrangler d1 export upk --remote \
  --config "$CONFIG" --compatibility sqlite3_cli_only -y --output "$SQL" \
  2>&1 | sed -E 's#https://[^[:space:]]+# [URL TEMPORAIRE MASQUÉE]#g'

[[ -s "$SQL" ]] || {
  echo "Erreur : export SQL vide ou absent." >&2
  exit 1
}

gzip -c "$SQL" > "$GZ"
[[ -s "$GZ" ]] || {
  echo "Erreur : archive gzip vide ou absente." >&2
  exit 1
}

SHA="$(sha256sum "$GZ" | cut -d' ' -f1)"
printf '%s  %s\n' "$SHA" "$BASE.sql.gz" > "$CHECKSUM"

echo "Envoi de l'archive vers R2..."
"${PNPM[@]}" -C apps/web exec wrangler r2 object put "$BUCKET/$KEY" \
  --file "$GZ" --remote

echo "Envoi du checksum vers R2..."
"${PNPM[@]}" -C apps/web exec wrangler r2 object put "$BUCKET/$KEY.sha256" \
  --file "$CHECKSUM" --remote

echo "Vérification par téléchargement depuis R2..."
"${PNPM[@]}" -C apps/web exec wrangler r2 object get "$BUCKET/$KEY" \
  --file "$DOWNLOADED/$BASE.sql.gz" --remote

"${PNPM[@]}" -C apps/web exec wrangler r2 object get "$BUCKET/$KEY.sha256" \
  --file "$DOWNLOADED/$BASE.sql.gz.sha256" --remote

[[ -s "$DOWNLOADED/$BASE.sql.gz" && -s "$DOWNLOADED/$BASE.sql.gz.sha256" ]] || {
  echo "Erreur : archive ou checksum absent après téléchargement." >&2
  exit 1
}

(
  cd "$DOWNLOADED"
  sha256sum --check "$BASE.sql.gz.sha256"
)

echo "Sauvegarde vérifiée : r2://$BUCKET/$KEY"
echo "SHA-256 : $SHA"
