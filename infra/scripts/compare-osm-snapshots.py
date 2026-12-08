#!/usr/bin/env python3
"""Read-only comparison of two Niger-only normalized OSM place snapshots.

This tool never connects to D1 and never generates executable SQL. Missing
records are review candidates only; they are never automatically deleted.
"""
from __future__ import annotations

import argparse
import csv
import json
from collections import Counter
from pathlib import Path

NIGER_BOUNDS = (11.0, 24.0, 0.0, 16.5)
COMPARE_FIELDS = (
    "nom", "categorie_slug", "latitude", "longitude", "quartier",
    "adresse", "telephone", "site_web", "horaires", "description", "osm_tags",
)


def load_snapshot(manifest_path: Path) -> dict[str, dict]:
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    if manifest.get("scope") != "Niger only":
        raise ValueError(f"{manifest_path}: scope must be exactly 'Niger only'")
    records: list[dict] = []
    if not isinstance(manifest.get("chunks"), list):
        raise ValueError(f"{manifest_path}: missing chunks manifest")
    total = 0
    for chunk in manifest["chunks"]:
        path = manifest_path.parent / Path(chunk["path"]).name
        batch = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(batch, list) or len(batch) != int(chunk["count"]):
            raise ValueError(f"Invalid chunk or count mismatch: {path}")
        records.extend(batch)
        total += len(batch)
    if total != int(manifest.get("record_count", -1)):
        raise ValueError(f"Manifest total mismatch in {manifest_path}")
    indexed: dict[str, dict] = {}
    duplicates: list[str] = []
    for place in records:
        if str(place.get("pays") or place.get("country_code") or "").upper() != "NE":
            raise ValueError("Non-Niger record found; comparison stopped.")
        try:
            lat, lon = float(place["latitude"]), float(place["longitude"])
        except (KeyError, TypeError, ValueError):
            raise ValueError(f"Invalid coordinates for {place.get('id')}")
        south, north, west, east = NIGER_BOUNDS
        if not (south <= lat <= north and west <= lon <= east):
            raise ValueError(f"Coordinates outside Niger safety bounds: {place.get('id')}")
        osm_type, osm_id = str(place.get("osm_type") or ""), str(place.get("osm_id") or "")
        if osm_type not in {"node", "way", "relation"} or not osm_id.isdigit():
            raise ValueError(f"Invalid OSM identity: {place.get('id')}")
        key = f"{osm_type}:{osm_id}"
        if key in indexed:
            duplicates.append(key)
        indexed[key] = place
    if duplicates:
        repeated = sorted(set(duplicates))
        raise ValueError("Duplicate OSM identities: " + ", ".join(repeated[:20]))
    return indexed


def write_csv(path: Path, rows: list[dict]) -> None:
    fields = ["osm_identity", "id", "nom", "categorie_slug", "latitude", "longitude", "changed_fields"]
    with path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writeheader()
        for row in rows:
            writer.writerow({key: row.get(key, "") for key in fields})


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--current", type=Path, required=True, help="Current snapshot manifest.json")
    parser.add_argument("--incoming", type=Path, required=True, help="Incoming snapshot manifest.json")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()

    current = load_snapshot(args.current)
    incoming = load_snapshot(args.incoming)
    args.out.mkdir(parents=True, exist_ok=True)

    new_rows, changed_rows, missing_rows = [], [], []
    for key, new in sorted(incoming.items()):
        old = current.get(key)
        row = {
            "osm_identity": key,
            "id": new.get("id", ""),
            "nom": new.get("nom", ""),
            "categorie_slug": new.get("categorie_slug", ""),
            "latitude": new.get("latitude", ""),
            "longitude": new.get("longitude", ""),
        }
        if old is None:
            row["changed_fields"] = "new_record"
            new_rows.append(row)
            continue
        changed = [field for field in COMPARE_FIELDS if old.get(field) != new.get(field)]
        if changed:
            row["changed_fields"] = ",".join(changed)
            changed_rows.append(row)

    for key, old in sorted(current.items()):
        if key not in incoming:
            missing_rows.append({
                "osm_identity": key,
                "id": old.get("id", ""),
                "nom": old.get("nom", ""),
                "categorie_slug": old.get("categorie_slug", ""),
                "latitude": old.get("latitude", ""),
                "longitude": old.get("longitude", ""),
                "changed_fields": "not_in_incoming_snapshot_review_only",
            })

    write_csv(args.out / "new-records-review.csv", new_rows)
    write_csv(args.out / "changed-records-review.csv", changed_rows)
    write_csv(args.out / "missing-records-review-only.csv", missing_rows)

    summary = {
        "scope": "Niger only",
        "current_snapshot": json.loads(args.current.read_text(encoding="utf-8")).get("snapshot"),
        "incoming_snapshot": json.loads(args.incoming.read_text(encoding="utf-8")).get("snapshot"),
        "current_records": len(current),
        "incoming_records": len(incoming),
        "new_records_for_review": len(new_rows),
        "changed_records_for_review": len(changed_rows),
        "missing_records_review_only": len(missing_rows),
        "automatic_deletions": 0,
        "automatic_d1_writes": 0,
        "fields_compared": list(COMPARE_FIELDS),
    }
    (args.out / "summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
