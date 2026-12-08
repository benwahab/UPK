#!/usr/bin/env python3
"""Read-only comparison of OSM review candidates against UPK production D1."""
import csv
import json
import os
import sys
import urllib.request
import zipfile
from pathlib import Path

ACCOUNT_ID = os.environ["CLOUDFLARE_ACCOUNT_ID"]
DATABASE_ID = os.environ["D1_DATABASE_ID"]
TOKEN = os.environ["CLOUDFLARE_API_TOKEN"]
ARCHIVE = Path("comparison-artifact.zip")
OUT = Path("d1-osm-identity-review")
BATCH = 1000

def d1_query(sql):
    url = f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT_ID}/d1/database/{DATABASE_ID}/query"
    body = json.dumps({"sql": sql}).encode()
    req = urllib.request.Request(url, data=body, headers={
        "Authorization": f"Bearer {TOKEN}",
        "Content-Type": "application/json",
    }, method="POST")
    with urllib.request.urlopen(req, timeout=60) as response:
        payload = json.loads(response.read())
    if not payload.get("success"):
        raise RuntimeError(json.dumps(payload.get("errors", payload), ensure_ascii=False))
    result = payload.get("result", [])
    if not result or not result[0].get("success", True):
        raise RuntimeError(json.dumps(result, ensure_ascii=False))
    return result[0].get("results", [])

def main():
    OUT.mkdir(exist_ok=True)
    with zipfile.ZipFile(ARCHIVE) as archive:
        names = archive.namelist()
        candidate_file = next((n for n in names if n.endswith("new-records-review.csv")), None)
        if not candidate_file:
            raise RuntimeError("new-records-review.csv absent de l'artefact")
        with archive.open(candidate_file) as stream:
            rows = list(csv.DictReader((line.decode("utf-8-sig") for line in stream)))

    candidates = {}
    for row in rows:
        identity = (row.get("osm_identity") or "").strip()
        if identity and ":" in identity:
            osm_type, osm_id = identity.split(":", 1)
            candidates[(osm_type, osm_id)] = row

    production = set()
    offset = 0
    while True:
        batch = d1_query(
            "SELECT osm_type, osm_id FROM places "
            "WHERE osm_id IS NOT NULL ORDER BY osm_type, osm_id "
            f"LIMIT {BATCH} OFFSET {offset}"
        )
        for item in batch:
            production.add((str(item["osm_type"]), str(item["osm_id"])))
        if len(batch) < BATCH:
            break
        offset += BATCH

    matched = []
    new = []
    for key, row in candidates.items():
        target = matched if key in production else new
        target.append(row)

    fields = ["osm_identity", "id", "nom", "categorie_slug", "latitude", "longitude", "changed_fields"]
    for filename, data in (("already-in-production.csv", matched), ("not-found-in-production.csv", new)):
        with (OUT / filename).open("w", newline="", encoding="utf-8-sig") as f:
            writer = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore")
            writer.writeheader()
            writer.writerows(data)

    summary = {
        "comparison": "exact OSM identity (osm_type + osm_id)",
        "production_places_with_osm_id": len(production),
        "candidate_rows_in_report": len(rows),
        "unique_candidate_identities": len(candidates),
        "already_in_production": len(matched),
        "not_found_in_production": len(new),
        "read_only": True,
        "writes": 0,
    }
    (OUT / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
