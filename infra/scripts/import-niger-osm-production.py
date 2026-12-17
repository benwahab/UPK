#!/usr/bin/env python3
"""Safe, idempotent import of the Niger OSM snapshot into UPK D1.

Default mode is a read-only preflight. Pass --apply to write.
All imported places remain unpublished and unverified for human moderation.
"""
import datetime
import glob
import json
import os
import sys
import urllib.error
import urllib.request

ACCOUNT = "e354b8c45c7d099a846d530af7e84014"
DATABASE = "3b364a13-7620-415d-8b7f-6ec9d79a6d66"
TOKEN = os.environ.get("CLOUDFLARE_API_TOKEN")
BASE = f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/d1/database/{DATABASE}/query"
ATTR = "© les contributeurs OpenStreetMap"
SOURCE_URL = "https://download.geofabrik.de/africa/niger-latest.osm.pbf"
SNAPSHOT = "2026-12-08"
RUN_ID = "osm-ne-2026-12-08-all-useful"
ROOT = "upk-niger-candidates"


def sqlq(value):
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "1" if value else "0"
    if isinstance(value, (int, float)):
        return str(value)
    return "'" + str(value).replace("\\", "\\\\").replace("'", "''") + "'"


def query(sql):
    if not TOKEN:
        raise RuntimeError("CLOUDFLARE_API_TOKEN absent")
    req = urllib.request.Request(
        BASE,
        data=json.dumps({"sql": sql}).encode(),
        headers={"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as response:
            data = json.load(response)
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f"D1 API HTTP {exc.code}: {exc.read().decode(errors='replace')[:1500]}")
    if not data.get("success"):
        raise RuntimeError(json.dumps(data.get("errors"), ensure_ascii=False))
    return data["result"][0]["results"]


def load_snapshot():
    manifest_path = os.path.join(ROOT, "manifest.json")
    report_path = os.path.join(ROOT, "review-report.json")
    if not os.path.isfile(manifest_path) or not os.path.isfile(report_path):
        raise RuntimeError("Manifest ou rapport de revue absent")
    manifest = json.load(open(manifest_path, encoding="utf-8"))
    report = json.load(open(report_path, encoding="utf-8"))
    rows = []
    files = sorted(glob.glob(os.path.join(ROOT, "places-*.json")))
    if len(files) != 28:
        raise RuntimeError(f"28 fichiers attendus, {len(files)} trouvés")
    for filename in files:
        rows.extend(json.load(open(filename, encoding="utf-8")))
    if len(rows) != manifest.get("record_count") or len(rows) != 19112:
        raise RuntimeError(f"Snapshot incomplet: {len(rows)} enregistrements")
    return rows, manifest, report


def validate_rows(rows):
    seen = set()
    invalid = []
    for row in rows:
        key = (row.get("osm_type"), str(row.get("osm_id")))
        if not all(key) or key in seen:
            invalid.append(f"identité OSM absente ou dupliquée: {key}")
        seen.add(key)
        lat, lon = row.get("latitude"), row.get("longitude")
        if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
            invalid.append(f"coordonnées absentes: {key}")
        elif not (-90 <= lat <= 90 and -180 <= lon <= 180):
            invalid.append(f"coordonnées hors limites: {key}")
        if not row.get("id") or not row.get("categorie_slug"):
            invalid.append(f"identifiant ou catégorie absent: {key}")
        if not row.get("nom") or not row.get("nom_normalise"):
            invalid.append(f"libellé technique requis par le schéma absent: {key}")
    if invalid:
        raise RuntimeError("Prévalidation échouée: " + "; ".join(invalid[:20]))
    return seen


def main():
    apply = "--apply" in sys.argv[1:]
    rows, manifest, report = load_snapshot()
    snapshot_keys = validate_rows(rows)
    print(f"Snapshot vérifié: {len(rows)} fiches, {len(snapshot_keys)} identités OSM uniques")

    cats = query("SELECT id, slug FROM categories")
    catmap = {}
    for category in cats:
        catmap.setdefault(category["slug"], category["id"])
    missing = sorted({row["categorie_slug"] for row in rows if row["categorie_slug"] not in catmap})
    if missing:
        raise RuntimeError(f"Catégories absentes de la taxonomie UPK: {missing}")

    # The unique index covers every non-null OSM identity, regardless of source.
    existing_rows = query("SELECT osm_type, osm_id, id FROM places WHERE osm_id IS NOT NULL")
    existing = {(row["osm_type"], str(row["osm_id"])): row["id"] for row in existing_rows}
    existing_ids = {row["id"]: (row["osm_type"], str(row["osm_id"])) for row in existing_rows}
    for row in rows:
        key = (row["osm_type"], str(row["osm_id"]))
        conflicting_key = existing_ids.get(row["id"])
        if conflicting_key is not None and conflicting_key != key:
            raise RuntimeError(f"Collision d'identifiant de fiche {row['id']}: {conflicting_key} vs {key}")
    unique = {}
    for row in rows:
        unique.setdefault((row["osm_type"], str(row["osm_id"])), row)
    new_rows = [row for key, row in unique.items() if key not in existing]
    print(
        f"Déjà présentes: {len(set(unique).intersection(existing))}; "
        f"nouvelles à intégrer: {len(new_rows)}; "
        f"sans nom source: {sum(bool(r.get('nom_absent')) for r in new_rows)}"
    )

    if not apply:
        print("PRÉVALIDATION SEULEMENT — aucune écriture D1. Ajouter --apply pour importer.")
        return

    now = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    query(
        "INSERT OR IGNORE INTO data_import_runs "
        "(id,country_code,provider,dataset,dataset_version,source_url,licence,attribution,"
        "started_at,records_read,records_inserted,records_updated,records_merged,records_held,records_rejected,status) VALUES ("
        + ",".join(map(sqlq, [
            RUN_ID, "NE", "openstreetmap", "Geofabrik Niger OSM PBF", SNAPSHOT,
            SOURCE_URL, "ODbL-1.0", ATTR, now, len(rows), 0, 0, 0, 0, 0, "running"
        ])) + ")"
    )

    place_cols = [
        "id", "nom", "nom_normalise", "description", "category_id", "region_id",
        "departement_id", "commune_id", "ville_zone_id", "quartier", "adresse",
        "latitude", "longitude", "telephone", "horaires", "site_web",
        "statut_publication", "statut_verification", "source", "osm_id", "osm_type",
        "licence_source", "importe_le", "metadata", "langue", "actif",
        "created_at", "updated_at", "country_code", "quartier_id",
        "quartier_normalise", "source_url", "osm_tags"
    ]
    source_cols = [
        "id", "place_id", "provider", "source_record_id", "source_url",
        "dataset_version", "licence", "attribution", "confidence", "imported_at"
    ]
    inserted = 0
    try:
        for start in range(0, len(new_rows), 40):
            batch = new_rows[start:start + 40]
            place_values = []
            for row in batch:
                name_missing = bool(row.get("nom_absent"))
                metadata = {
                    "nom_absent": name_missing,
                    "nom_source": None if name_missing else row.get("nom"),
                    "libelle_affichage_technique": row.get("nom") if name_missing else None,
                    "categorie_slug": row["categorie_slug"],
                    "needs_admin_mapping": True,
                    "dataset": SNAPSHOT,
                    "moderation": "integrable_pending_review",
                }
                values = [
                    row["id"], row["nom"], row["nom_normalise"], row.get("description"),
                    catmap[row["categorie_slug"]], None, None, None, None,
                    row.get("quartier"), row.get("adresse"), row["latitude"], row["longitude"],
                    row.get("telephone"), row.get("horaires"), row.get("site_web"),
                    "en_attente", "a_verifier", "openstreetmap", str(row["osm_id"]),
                    row["osm_type"], "ODbL-1.0", row.get("importe_le") or now,
                    json.dumps(metadata, ensure_ascii=False, separators=(",", ":")),
                    row.get("langue") or "fr", 1, now, now, "NE",
                    row.get("quartier_id"), row.get("quartier_normalise"),
                    row.get("source_url"), row.get("osm_tags")
                ]
                place_values.append("(" + ",".join(sqlq(v) for v in values) + ")")
            query(f"INSERT OR IGNORE INTO places ({','.join(place_cols)}) VALUES " + ",".join(place_values))

            # Create provenance only for rows that actually exist with this exact OSM identity.
            source_values = []
            for row in batch:
                key = (row["osm_type"], str(row["osm_id"]))
                actual = query(
                    "SELECT id FROM places WHERE osm_type=" + sqlq(key[0]) +
                    " AND osm_id=" + sqlq(key[1]) + " LIMIT 1"
                )
                if not actual:
                    raise RuntimeError(f"Fiche introuvable après insertion: {key}")
                source_id = f"src_{row['osm_type']}_{row['osm_id']}"
                source_values.append("(" + ",".join(map(sqlq, [
                    source_id, actual[0]["id"], "openstreetmap",
                    f"osm:{row['osm_type']}:{row['osm_id']}", row.get("source_url"),
                    SNAPSHOT, "ODbL-1.0", ATTR, None, now
                ])) + ")")
            if source_values:
                query(
                    f"INSERT OR IGNORE INTO place_sources ({','.join(source_cols)}) VALUES "
                    + ",".join(source_values)
                )
            inserted += len(batch)
            print(f"Lots traités: {min(start + len(batch), len(new_rows))}/{len(new_rows)}", flush=True)

        provenance_count = query(
            "SELECT COUNT(*) AS n FROM place_sources WHERE provider='openstreetmap' "
            f"AND dataset_version={sqlq(SNAPSHOT)} AND imported_at={sqlq(now)}"
        )[0]["n"]
        query(
            "UPDATE data_import_runs SET completed_at=" + sqlq(now) +
            ", records_inserted=" + str(inserted) +
            ", status='published' WHERE id=" + sqlq(RUN_ID)
        )
        total = query("SELECT COUNT(*) AS total FROM places WHERE source='openstreetmap'")[0]["total"]
        print(json.dumps({
            "snapshot_records": len(rows),
            "unique_snapshot": len(unique),
            "already_present": len(set(unique).intersection(existing)),
            "insert_attempted": inserted,
            "source_records_created": provenance_count,
            "total_osm_places": total,
            "unnamed_in_snapshot": sum(bool(row.get("nom_absent")) for row in rows),
            "publication_status": "en_attente",
            "verification_status": "a_verifier",
        }, ensure_ascii=False), flush=True)
    except Exception:
        query(
            "UPDATE data_import_runs SET completed_at=" + sqlq(now) +
            ", status='failed' WHERE id=" + sqlq(RUN_ID)
        )
        raise


if __name__ == "__main__":
    main()
