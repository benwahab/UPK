#!/usr/bin/env python3
"""Import idempotent du snapshot OSM Niger vers D1, en attente de modération."""
import argparse, datetime, glob, json, os, sys, urllib.request, urllib.error

ACCOUNT = "e354b8c45c7d099a846d530af7e84014"
DATABASE = "3b364a13-7620-415d-8b7f-6ec9d79a6d66"
BASE = f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/d1/database/{DATABASE}/query"
ATTR = "© les contributeurs OpenStreetMap"
SOURCE_URL = "https://download.geofabrik.de/africa/niger-latest.osm.pbf"
SNAPSHOT = "2026-12-08"

def sqlq(v):
    if v is None: return "NULL"
    if isinstance(v, bool): return "1" if v else "0"
    if isinstance(v, (int, float)): return str(v)
    return "'" + str(v).replace("\\", "\\\\").replace("'", "''") + "'"

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true", help="autorise les écritures D1; sans ce drapeau, prévisualisation seulement")
    parser.add_argument("--source-dir", default="upk-niger-candidates")
    args = parser.parse_args()

    token = os.environ.get("CLOUDFLARE_API_TOKEN")
    if args.apply and not token:
        raise SystemExit("CLOUDFLARE_API_TOKEN est requis avec --apply")

    def query(sql):
        if not args.apply:
            raise RuntimeError("Une requête D1 ne peut être exécutée qu'avec --apply")
        req = urllib.request.Request(BASE, data=json.dumps({"sql": sql}).encode(), headers={
            "Authorization": f"Bearer {token}", "Content-Type": "application/json"
        }, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=120) as response:
                data = json.load(response)
        except urllib.error.HTTPError as exc:
            raise RuntimeError(f"D1 API HTTP {exc.code}: {exc.read().decode(errors='replace')[:1500]}")
        if not data.get("success"):
            raise RuntimeError(json.dumps(data.get("errors"), ensure_ascii=False))
        return data["result"][0]

    root = args.source_dir
    with open(os.path.join(root, "manifest.json"), encoding="utf-8") as stream:
        manifest = json.load(stream)
    rows = []
    for filename in sorted(glob.glob(os.path.join(root, "places-*.json"))):
        with open(filename, encoding="utf-8") as stream:
            rows.extend(json.load(stream))
    if len(rows) != manifest.get("record_count") or len(rows) != 19112:
        raise RuntimeError(f"Snapshot incomplet ou inattendu: {len(rows)} lignes")

    # Déduplication stricte sur l'identité OSM; aucun rapprochement nominal n'est utilisé.
    unique = {}
    duplicate_source_ids = 0
    for row in rows:
        key = (row.get("osm_type"), str(row.get("osm_id")))
        if not all(key) or key in unique:
            duplicate_source_ids += 1
            continue
        unique[key] = row

    if not args.apply:
        print(json.dumps({
            "mode": "dry-run",
            "snapshot_records": len(rows),
            "unique_osm_identities": len(unique),
            "unnamed_records": sum(bool(r.get("nom_absent")) for r in rows),
            "note": "Aucune écriture D1; le précontrôle de taxonomie et des identités nécessite --apply."
        }, ensure_ascii=False))
        return

    categories = query("SELECT id, slug FROM categories")["results"]
    category_map = {item["slug"]: item["id"] for item in categories}
    existing_rows = query("SELECT id, osm_type, osm_id FROM places WHERE osm_id IS NOT NULL")["results"]
    existing_by_osm = {(r["osm_type"], str(r["osm_id"])): r["id"] for r in existing_rows}
    existing_ids = {r["id"] for r in existing_rows}

    ready, held = [], []
    for key, row in unique.items():
        lat, lon = row.get("latitude"), row.get("longitude")
        if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)) or not (-90 <= lat <= 90 and -180 <= lon <= 180):
            held.append((row, "coordonnees_absentes_ou_invalides")); continue
        if not row.get("nom") or not row.get("nom_normalise"):
            held.append((row, "designation_absente")); continue
        if row.get("categorie_slug") not in category_map:
            held.append((row, "categorie_non_mappee")); continue
        if key in existing_by_osm:
            continue
        if row.get("id") in existing_ids:
            held.append((row, "collision_identifiant_interne")); continue
        ready.append(row)

    print(json.dumps({
        "mode": "apply", "snapshot_records": len(rows), "unique_osm_identities": len(unique),
        "already_present": len(unique) - len(ready) - len(held),
        "ready_to_insert": len(ready), "held": len(held),
        "unnamed_ready": sum(bool(r.get("nom_absent")) for r in ready),
        "duplicate_source_ids": duplicate_source_ids
    }, ensure_ascii=False), flush=True)

    run_id = "osm-ne-2026-12-08-all-pending"
    now = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    query("INSERT OR IGNORE INTO data_import_runs "
          "(id,country_code,provider,dataset,dataset_version,source_url,licence,attribution,started_at,records_read,records_inserted,records_updated,records_merged,records_held,records_rejected,status) VALUES (" +
          ",".join(map(sqlq, [run_id, "NE", "openstreetmap", "Geofabrik Niger OSM PBF", SNAPSHOT, SOURCE_URL, "ODbL-1.0", ATTR, now, len(rows), 0, 0, 0, len(held), duplicate_source_ids, "running"])) + ")")

    place_columns = ["id","nom","nom_normalise","description","category_id","region_id","departement_id","commune_id","ville_zone_id","quartier","adresse","latitude","longitude","telephone","horaires","site_web","statut_publication","statut_verification","source","osm_id","osm_type","licence_source","importe_le","metadata","langue","actif","created_at","updated_at","country_code","quartier_id","quartier_normalise","source_url","osm_tags"]
    source_columns = ["id","place_id","provider","source_record_id","source_url","dataset_version","source_updated_at","licence","attribution","confidence","imported_at"]
    inserted_total = 0
    source_total = 0

    for start in range(0, len(ready), 35):
        batch = ready[start:start + 35]
        place_values, source_values = [], []
        for row in batch:
            metadata = {
                "nom_absent": bool(row.get("nom_absent")),
                "categorie_slug": row["categorie_slug"],
                "needs_admin_mapping": True,
                "dataset": SNAPSHOT,
                "import_status": "integrable_pending_review",
                "moderation_note": "Import OSM non vérifié; corrections attendues par signalement/modération."
            }
            vals = [
                row["id"], row["nom"], row["nom_normalise"], row.get("description"),
                category_map[row["categorie_slug"]], None, None, None, None,
                row.get("quartier"), row.get("adresse"), row["latitude"], row["longitude"],
                row.get("telephone"), row.get("horaires"), row.get("site_web"),
                "en_attente", "a_verifier", "openstreetmap", str(row["osm_id"]), row["osm_type"],
                "ODbL-1.0", row.get("importe_le") or now,
                json.dumps(metadata, ensure_ascii=False, separators=(",", ":")),
                "fr", 1, now, now, "NE", row.get("quartier_id"),
                row.get("quartier_normalise"), row.get("source_url"), row.get("osm_tags")
            ]
            place_values.append("(" + ",".join(sqlq(v) for v in vals) + ")")
            source_vals = [
                "src_" + row["osm_type"] + "_" + str(row["osm_id"]), row["id"],
                "openstreetmap", "osm:" + row["osm_type"] + ":" + str(row["osm_id"]),
                row.get("source_url"), SNAPSHOT, None, "ODbL-1.0", ATTR, 0.95, now
            ]
            source_values.append("(" + ",".join(sqlq(v) for v in source_vals) + ")")

        result = query(f"INSERT OR IGNORE INTO places ({','.join(place_columns)}) VALUES " + ",".join(place_values))
        inserted_total += result.get("meta", {}).get("changes", 0)
        # La provenance n'est liée qu'aux fiches dont l'identité OSM et l'ID interne correspondent.
        source_sql = (f"INSERT OR IGNORE INTO place_sources ({','.join(source_columns)}) "
                      "SELECT v.* FROM (VALUES " + ",".join(source_values) + ") AS v "
                      "WHERE EXISTS (SELECT 1 FROM places p WHERE p.id=v.column2 AND p.osm_type=v.column10 AND p.osm_id=v.column9)")
        # SQLite/D1 ne nomme pas les colonnes d'un VALUES dérivé de façon portable:
        # insertion source ligne par ligne avec SELECT explicite et identité contrôlée.
        for row in batch:
            source_id = "src_" + row["osm_type"] + "_" + str(row["osm_id"])
            source_record = "osm:" + row["osm_type"] + ":" + str(row["osm_id"])
            source_sql = ("INSERT OR IGNORE INTO place_sources "
                          "(id,place_id,provider,source_record_id,source_url,dataset_version,source_updated_at,licence,attribution,confidence,imported_at) "
                          "SELECT " + ",".join(map(sqlq, [source_id, row["id"], "openstreetmap", source_record, row.get("source_url"), SNAPSHOT, None, "ODbL-1.0", ATTR, 0.95, now])) +
                          " WHERE EXISTS (SELECT 1 FROM places WHERE id=" + sqlq(row["id"]) +
                          " AND osm_type=" + sqlq(row["osm_type"]) + " AND osm_id=" + sqlq(str(row["osm_id"])) + ")")
            source_result = query(source_sql)
            source_total += source_result.get("meta", {}).get("changes", 0)
        print(f"Lot {min(start + len(batch), len(ready))}/{len(ready)} traité", flush=True)

    # Statut final conforme à la contrainte SQL (running/validated/failed/published).
    final_now = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    query("UPDATE data_import_runs SET completed_at=" + sqlq(final_now) +
          ", records_inserted=" + str(inserted_total) +
          ", records_held=" + str(len(held)) +
          ", status='published' WHERE id=" + sqlq(run_id))
    print(json.dumps({
        "snapshot_records": len(rows), "unique_osm_identities": len(unique),
        "places_inserted": inserted_total, "source_links_created": source_total,
        "held": len(held), "unnamed_inserted": sum(bool(r.get("nom_absent")) for r in ready)
    }, ensure_ascii=False), flush=True)

if __name__ == "__main__":
    main()
