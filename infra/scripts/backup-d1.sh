#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

if command -v pnpm >/dev/null 2>&1; then
  PNPM=(pnpm)
else
  PNPM=(corepack pnpm)
fi

for command in gzip sha256sum mktemp node; do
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
PREFIX="d1"
CONFIG="../../infra/wrangler.toml"

# Les identifiants de compte et de base sont déjà déclarés dans wrangler.toml.
# Les lire ici évite de dupliquer des valeurs de production dans les secrets CI.
CONFIG_VALUES="$(node --input-type=module - "$ROOT/infra/wrangler.toml" <<'NODE'
import { readFileSync } from "node:fs";
const toml = readFileSync(process.argv[2], "utf8");
const account = toml.match(/^CLOUDFLARE_ACCOUNT_ID\s*=\s*"([^"]+)"/m)?.[1];
const databaseBlock = toml.match(/\[\[d1_databases\]\]([\s\S]*?)(?=\n\[\[|\n\[|$)/);
const database = databaseBlock?.[1]?.match(/^database_id\s*=\s*"([^"]+)"/m)?.[1];
if (!account || !database) {
  console.error("Impossible de lire CLOUDFLARE_ACCOUNT_ID ou database_id dans infra/wrangler.toml.");
  process.exit(1);
}
process.stdout.write(account + "\\n" + database);
NODE
)"
mapfile -t CONFIG_LINES <<< "$CONFIG_VALUES"
export CLOUDFLARE_ACCOUNT_ID="${CLOUDFLARE_ACCOUNT_ID:-${CONFIG_LINES[0]:-}}"
export CLOUDFLARE_D1_DATABASE_ID="${CLOUDFLARE_D1_DATABASE_ID:-${CONFIG_LINES[1]:-}}"

TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/upk-backup.XXXXXX")"

cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

FULL_SQL="$TMP_DIR/$BASE.full.sql"
FULL_GZ="$TMP_DIR/$BASE.sql.gz"
D1_SQL="$TMP_DIR/$BASE.d1.sql"
D1_GZ="$TMP_DIR/$BASE.d1.sql.gz"
RESTORE_FTS="$TMP_DIR/$BASE.restore-fts.sql"
DOWNLOADED="$TMP_DIR/verify"
mkdir -p "$DOWNLOADED"

echo "Lecture seule : inventaire des tables D1 exportables..."
TABLE_QUERY="SELECT t.name FROM sqlite_schema AS t WHERE t.type = 'table' AND t.name NOT LIKE 'sqlite_%' AND NOT EXISTS (SELECT 1 FROM sqlite_schema AS v WHERE v.type = 'table' AND upper(COALESCE(v.sql, '')) LIKE 'CREATE VIRTUAL TABLE%' AND (t.name = v.name OR t.name GLOB v.name || '_*')) ORDER BY t.name;"
TABLE_JSON="$("${PNPM[@]}" -C apps/web exec wrangler d1 execute upk --remote --json --config "$CONFIG" --command "$TABLE_QUERY")"
mapfile -t TABLES < <(printf '%s' "$TABLE_JSON" | node -e '
let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", chunk => input += chunk);
process.stdin.on("end", () => {
  let parsed;
  try { parsed = JSON.parse(input); } catch { console.error("Réponse JSON D1 illisible."); process.exit(2); }
  const names = [];
  const walk = value => {
    if (Array.isArray(value)) return value.forEach(walk);
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value.results)) {
      for (const row of value.results) {
        if (row && typeof row.name === "string") names.push(row.name);
        else walk(row);
      }
    }
    for (const [key, child] of Object.entries(value)) if (key !== "results") walk(child);
  };
  walk(parsed);
  const unique = [...new Set(names)].filter(name => /^[A-Za-z_][A-Za-z0-9_]*$/.test(name));
  if (!unique.length) { console.error("Aucune table D1 exportable détectée ; arrêt sans archive incomplète."); process.exit(3); }
  unique.sort().forEach(name => console.log(name));
});
')
[[ "${#TABLES[@]}" -gt 0 ]] || {
  echo "Erreur : aucune table D1 exportable détectée." >&2
  exit 1
}

TABLE_ARGS=()
for table in "${TABLES[@]}"; do
  TABLE_ARGS+=(--table "$table")
done

if [[ -z "${D1_REST_API_TOKEN:-}" ]]; then
  echo "Erreur : le jeton API Cloudflare (D1_REST_API_TOKEN) est manquant." >&2
  exit 1
fi

# L'API REST Cloudflare gère l'export asynchrone et son URL temporaire.
# Le jeton REST D1 est séparé du jeton Wrangler utilisé pour R2.
export_d1_sql() {
  local output="$1"
  local compatibility="$2"
  shift 2
  node --input-type=module - "$output" "$compatibility" "$@" <<'NODE'
import { writeFile } from "node:fs/promises";

const [output, compatibility, ...tables] = process.argv.slice(2);
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const databaseId = process.env.CLOUDFLARE_D1_DATABASE_ID;
const token = process.env.D1_REST_API_TOKEN;
const endpoint = `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/export`;

async function request(bookmark) {
  const body = {
    output_format: "polling",
    dump_options: { compatibility },
  };
  if (tables.length) body.dump_options.tables = tables;
  if (bookmark) body.current_bookmark = bookmark;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });
  let payload;
  try { payload = await response.json(); }
  catch { throw new Error(`Réponse Cloudflare non JSON (HTTP ${response.status}).`); }
  if (!response.ok || payload.success !== true) {
    const details = (payload.errors ?? []).map(error => `${error.code}: ${error.message}`).join("; ");
    throw new Error(`Export D1 refusé (HTTP ${response.status})${details ? ` — ${details}` : ""}`);
  }
  return payload.result;
}

let result = await request();
const deadline = Date.now() + 25 * 60_000;
while (result?.status === "active") {
  if (Date.now() >= deadline) throw new Error("Délai maximal d'export D1 dépassé ; export interrompu.");
  if (!result.at_bookmark) throw new Error("Cloudflare n'a pas fourni de bookmark pour poursuivre l'export.");
  await new Promise(resolve => setTimeout(resolve, 2_000));
  result = await request(result.at_bookmark);
}

if (result?.status !== "complete" || !result.result?.signed_url) {
  throw new Error(result?.error || `État final d'export D1 inattendu : ${result?.status ?? "inconnu"}.`);
}

const download = await fetch(result.result.signed_url, { signal: AbortSignal.timeout(10 * 60_000) });
if (!download.ok) throw new Error(`Téléchargement de l'export D1 impossible (HTTP ${download.status}).`);
const bytes = Buffer.from(await download.arrayBuffer());
if (bytes.length === 0) throw new Error("Cloudflare a renvoyé un export D1 vide.");
await writeFile(output, bytes, { flag: "wx" });
console.log(`Export D1 ${compatibility} téléchargé (${bytes.length} octets).`);
NODE
}

echo "Export complet d'archive SQLite via l'API REST Cloudflare (inclut FTS5)..."
export_d1_sql "$FULL_SQL" sqlite3_cli_only
[[ -s "$FULL_SQL" ]] || { echo "Erreur : export complet vide." >&2; exit 1; }

echo "Export D1 réimportable (tables ordinaires, sans tables virtuelles)..."
export_d1_sql "$D1_SQL" d1 "${TABLES[@]}"
[[ -s "$D1_SQL" ]] || { echo "Erreur : export D1 vide." >&2; exit 1; }

if grep -Eiq 'CREATE VIRTUAL TABLE|CREATE TABLE[^;]*places_fts_(data|idx|content|docsize|config)' "$D1_SQL"; then
  echo "Erreur : l'export D1 contient encore une table virtuelle ou une table FTS5 interne." >&2
  exit 1
fi

cat > "$RESTORE_FTS" <<'SQL'
-- À exécuter après l'import de l'archive .d1.sql dans D1.
-- Recrée l'index FTS5 sans ajouter ni modifier de fiche métier.
CREATE VIRTUAL TABLE IF NOT EXISTS places_fts USING fts5(
  nom,
  nom_normalise,
  description,
  quartier,
  content = 'places',
  content_rowid = 'rowid',
  tokenize = "unicode61 remove_diacritics 2"
);

CREATE TRIGGER IF NOT EXISTS places_ai AFTER INSERT ON places BEGIN
  INSERT INTO places_fts(rowid, nom, nom_normalise, description, quartier)
  VALUES (new.rowid, new.nom, new.nom_normalise, new.description, new.quartier);
END;

CREATE TRIGGER IF NOT EXISTS places_ad AFTER DELETE ON places BEGIN
  INSERT INTO places_fts(places_fts, rowid, nom, nom_normalise, description, quartier)
  VALUES ('delete', old.rowid, old.nom, old.nom_normalise, old.description, old.quartier);
END;

CREATE TRIGGER IF NOT EXISTS places_au AFTER UPDATE ON places BEGIN
  INSERT INTO places_fts(places_fts, rowid, nom, nom_normalise, description, quartier)
  VALUES ('delete', old.rowid, old.nom, old.nom_normalise, old.description, old.quartier);
  INSERT INTO places_fts(rowid, nom, nom_normalise, description, quartier)
  VALUES (new.rowid, new.nom, new.nom_normalise, new.description, new.quartier);
END;

INSERT INTO places_fts(places_fts) VALUES ('rebuild');
SQL

gzip -c "$FULL_SQL" > "$FULL_GZ"
gzip -c "$D1_SQL" > "$D1_GZ"
[[ -s "$FULL_GZ" && -s "$D1_GZ" && -s "$RESTORE_FTS" ]] || {
  echo "Erreur : un des fichiers de sauvegarde est vide." >&2
  exit 1
}

sha256sum "$FULL_GZ" | sed "s#  .*#  $BASE.sql.gz#" > "$FULL_GZ.sha256"
sha256sum "$D1_GZ" | sed "s#  .*#  $BASE.d1.sql.gz#" > "$D1_GZ.sha256"
sha256sum "$RESTORE_FTS" | sed "s#  .*#  $BASE.restore-fts.sql#" > "$RESTORE_FTS.sha256"

upload_and_verify() {
  local file="$1"
  local key="$2"
  local checksum="$file.sha256"
  local downloaded="$DOWNLOADED/$(basename "$file")"

  echo "Envoi R2 : $key"
  "${PNPM[@]}" -C apps/web exec wrangler r2 object put "$BUCKET/$PREFIX/$key" --file "$file" --remote
  "${PNPM[@]}" -C apps/web exec wrangler r2 object put "$BUCKET/$PREFIX/$key.sha256" --file "$checksum" --remote

  "${PNPM[@]}" -C apps/web exec wrangler r2 object get "$BUCKET/$PREFIX/$key" --file "$downloaded" --remote
  "${PNPM[@]}" -C apps/web exec wrangler r2 object get "$BUCKET/$PREFIX/$key.sha256" --file "$downloaded.sha256" --remote
  (cd "$DOWNLOADED" && sha256sum --check "$(basename "$downloaded").sha256")
}

upload_and_verify "$FULL_GZ" "$BASE.sql.gz"
upload_and_verify "$D1_GZ" "$BASE.d1.sql.gz"
upload_and_verify "$RESTORE_FTS" "$BASE.restore-fts.sql"

echo "Sauvegarde complète SQLite : r2://$BUCKET/$PREFIX/$BASE.sql.gz"
echo "Sauvegarde SQL réimportable D1 : r2://$BUCKET/$PREFIX/$BASE.d1.sql.gz"
echo "Reconstruction FTS5 : r2://$BUCKET/$PREFIX/$BASE.restore-fts.sql"
echo "Aucune donnée n'a été insérée, modifiée ou supprimée dans D1."
