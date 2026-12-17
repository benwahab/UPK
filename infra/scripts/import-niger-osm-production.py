#!/usr/bin/env python3
"""Import idempotent du snapshot OSM Niger vers D1, publié immédiatement et à vérifier."""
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
        seen_internal_ids = set()
        duplicate_internal_ids = invalid_coordinates = 0
        missing_designations = missing_categories = missing_osm_metadata = 0
        for row in unique.values():
            internal_id = row.get("id")
            if not internal_id or internal_id in seen_internal_ids:
                duplicate_internal_ids += 1
            else:
                seen_internal_ids.add(internal_id)
            lat, lon = row.get("latitude"), row.get("longitude")
            if (not isinstance(lat, (int, float)) or not isinstance(lon, (int, float))
                    or not (-90 <= lat <= 90 and -180 <= lon <= 180)):
                invalid_coordinates += 1
            if not row.get("nom") or not row.get("nom_normalise"):
                missing_designations += 1
            if not row.get("categorie_slug"):
                missing_categories += 1
            if not row.get("osm_type") or not row.get("osm_id") or not row.get("source_url"):
                missing_osm_metadata += 1
        report = {
            "mode": "dry-run", "snapshot_records": len(rows),
            "unique_osm_identities": len(unique),
            "duplicate_osm_identities": duplicate_source_ids,
            "duplicate_internal_ids": duplicate_internal_ids,
            "invalid_coordinates": invalid_coordinates,
            "missing_designations": missing_designations,
            "missing_category_slugs": missing_categories,
            "missing_osm_metadata": missing_osm_metadata,
            "unnamed_records": sum(bool(r.get("nom_absent")) for r in unique.values()),
            "writes_performed": 0,
            "note": "Contrôle local uniquement; les collisions et catégories existantes en D1 sont contrôlées pendant l'exécution autorisée."
        }
        print(json.dumps(report, ensure_ascii=False))
        if any((duplicate_internal_ids, invalid_coordinates, missing_designations, missing_categories, missing_osm_metadata)):
            raise SystemExit("Précontrôle local en échec: corriger les anomalies avant l'import.")
        return

    categories = query("SELECT id, slug FROM categories")["results"]
    category_map = {item["slug"]: item["id"] for item in categories}
    # Le poste de santé est rattaché à la rubrique Santé existante; le slug OSM original reste en metadata.
    category_aliases = {"poste-sante": "sante"}
    existing_rows = query("SELECT id, osm_type, osm_id FROM places")["results"]
    existing_by_osm = {(r["osm_type"], str(r["osm_id"])): r["id"] for r in existing_rows}
    existing_ids = {r["id"] for r in existing_rows}

    ready, held = [], []
    candidate_internal_ids = set()
    for key, row in unique.items():
        lat, lon = row.get("latitude"), row.get("longitude")
        if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)) or not (-90 <= lat <= 90 and -180 <= lon <= 180):
            held.append((row, "coordonnees_absentes_ou_invalides")); continue
        if not row.get("nom") or not row.get("nom_normalise"):
            held.append((row, "designation_absente")); continue
        resolved_category = category_aliases.get(row.get("categorie_slug"), row.get("categorie_slug"))
        if resolved_category not in category_map:
            held.append((row, "categorie_non_mappee")); continue
        if key in existing_by_osm:
            continue
        if row.get("id") in existing_ids or row.get("id") in candidate_internal_ids:
            held.append((row, "collision_identifiant_interne")); continue
        candidate_internal_ids.add(row.get("id"))
        ready.append(row)

    print(json.dumps({
        "mode": "apply", "snapshot_records": len(rows), "unique_osm_identities": len(unique),
        "already_present": len(unique) - len(ready) - len(held),
        "ready_to_insert": len(ready), "held": len(held),
        "unnamed_ready": sum(bool(r.get("nom_absent")) for r in ready),
        "duplicate_source_ids": duplicate_source_ids
    }, ensure_ascii=False), flush=True)

    run_id = "osm-ne-2026-12-08-published-unverified"
    now = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    query("INSERT OR IGNORE INTO data_import_runs "
          "(id,country_code,provider,dataset,dataset_version,source_url,licence,attribution,started_at,records_read,records_inserted,records_updated,records_merged,records_held,records_rejected,status) VALUES (" +
          ",".join(map(sqlq, [run_id, "NE", "openstreetmap", "Geofabrik Niger OSM PBF", SNAPSHOT, SOURCE_URL, "ODbL-1.0", ATTR, now, len(rows), 0, 0, 0, len(held), duplicate_source_ids, "running"])) + ")")

    place_columns = ["id","nom","nom_normalise","description","category_id","region_id","departement_id","commune_id","ville_zone_id","quartier","adresse","latitude","longitude","telephone","horaires","site_web","statut_publication","statut_verification","source","osm_id","osm_type","licence_source","importe_le","metadata","langue","actif","created_at","updated_at","country_code","quartier_id","quartier_normalise","source_url","osm_tags"]
    source_columns = ["id","place_id","provider","source_record_id","source_url","dataset_version","source_updated_at","licence","attribution","confidence","imported_at"]
    inserted_total = 0
    source_total = 0

    try:
        for start in range(0, len(ready), 35):
            batch = ready[start:start + 35]
            place_values = []
            for row in batch:
                metadata = {
                    "nom_absent": bool(row.get("nom_absent")),
                    "categorie_slug": row["categorie_slug"],
                    "categorie_slug_upk": category_aliases.get(row["categorie_slug"], row["categorie_slug"]),
                    "needs_admin_mapping": True,
                    "dataset": SNAPSHOT,
                    "import_status": "published_unverified",
                    "moderation_note": "Publié dès import; non vérifié. Contrôle et corrections attendus par modération/signalement."
                }
                vals = [
                    row["id"], row["nom"], row["nom_normalise"], row.get("description"),
                    category_map[category_aliases.get(row["categorie_slug"], row["categorie_slug"])], None, None, None, None,
                    row.get("quartier"), row.get("adresse"), row["latitude"], row["longitude"],
                    row.get("telephone"), row.get("horaires"), row.get("site_web"),
                    "valide", "a_verifier", "openstreetmap", str(row["osm_id"]), row["osm_type"],
                    "ODbL-1.0", row.get("importe_le") or now,
                    json.dumps(metadata, ensure_ascii=False, separators=(",", ":")),
                    "fr", 1, now, now, "NE", row.get("quartier_id"),
                    row.get("quartier_normalise"), row.get("source_url"), row.get("osm_tags")
                ]
                place_values.append("(" + ",".join(sqlq(v) for v in vals) + ")")
            result = query(f"INSERT OR IGNORE INTO places ({','.join(place_columns)}) VALUES " + ",".join(place_values))
            inserted_total += result.get("meta", {}).get("changes", 0)
            # Une requête par lot: provenance uniquement si l'identité et l'ID de fiche concordent.
            source_selects = []
            for row in batch:
                source_id = "src_" + row["osm_type"] + "_" + str(row["osm_id"])
                source_record = "osm:" + row["osm_type"] + ":" + str(row["osm_id"])
                values = [
                    source_id, row["id"], "openstreetmap", source_record,
                    row.get("source_url"), SNAPSHOT, None, "ODbL-1.0", ATTR, 0.95, now
                ]
                source_selects.append(
                    "SELECT " + ",".join(map(sqlq, values)) +
                    " WHERE EXISTS (SELECT 1 FROM places WHERE id=" + sqlq(row["id"]) +
                    " AND osm_type=" + sqlq(row["osm_type"]) +
                    " AND osm_id=" + sqlq(str(row["osm_id"])) + ")"
                )
            source_sql = (
                f"INSERT OR IGNORE INTO place_sources ({','.join(source_columns)}) "
                + " UNION ALL ".join(source_selects)
            )
            source_result = query(source_sql)
            source_total += source_result.get("meta", {}).get("changes", 0)
            print(f"Lot {min(start + len(batch), len(ready))}/{len(ready)} traité", flush=True)
    
    except Exception:
        failed_now = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
        try:
            query("UPDATE data_import_runs SET completed_at=" + sqlq(failed_now) + ", status='failed' WHERE id=" + sqlq(run_id))
        except Exception as status_error:
            print(f"Impossible de marquer le run en échec: {status_error}", file=sys.stderr)
        raise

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
