#!/usr/bin/env python3
"""Read-only exact-identity reconciliation of a HOT GeoJSON layer with UPK candidates.

No fuzzy name matching, coordinate matching, SQL generation, D1 access, or writes.
HOT GeoJSON may be a FeatureCollection or GeoJSON Text Sequence.
"""
from __future__ import annotations

import argparse
import csv
import json
import re
from collections import Counter
from pathlib import Path
from itertools import chain
from typing import Any

VALID_TYPES = {"node", "way", "relation"}


def identity_from_values(osm_type: Any, osm_id: Any) -> tuple[str, str] | None:
    kind = str(osm_type or "").strip().lower()
    raw_id = str(osm_id or "").strip()
    if "/" in raw_id:
        prefix, suffix = raw_id.split("/", 1)
        if prefix.lower() in VALID_TYPES and suffix.isdigit():
            return prefix.lower(), suffix
    if kind in VALID_TYPES and raw_id.isdigit():
        return kind, raw_id
    return None


def feature_identity(feature: dict[str, Any]) -> tuple[str, str] | None:
    props = feature.get("properties") or {}
    for source in (props, props.get("tags") if isinstance(props.get("tags"), dict) else {}):
        for key in ("@id", "osm_id", "osm_way_id", "osm_node_id", "osm_relation_id"):
            value = source.get(key)
            if value is None:
                continue
            if key == "@id" or (isinstance(value, str) and "/" in value):
                parsed = identity_from_values(None, value)
                if parsed:
                    return parsed
            kind = source.get("@type") or source.get("osm_type") or source.get("type")
            parsed = identity_from_values(kind, value)
            if parsed:
                return parsed
        parsed = identity_from_values(
            source.get("@type") or source.get("osm_type") or source.get("type"),
            source.get("id"),
        )
        if parsed:
            return parsed
    return None


def iter_features(path: Path):
    with path.open("r", encoding="utf-8") as stream:
        prefix = []
        for _ in range(12):
            line = stream.readline()
            if not line:
                break
            prefix.append(line)
            if '"FeatureCollection"' in line:
                payload = json.loads("".join(prefix) + stream.read())
                if payload.get("type") != "FeatureCollection" or not isinstance(payload.get("features"), list):
                    raise ValueError("FeatureCollection HOT invalide.")
                yield from payload["features"]
                return
        for number, line in enumerate(chain(prefix, stream), start=1):
            line = line.strip().lstrip("\\x1e").strip()
            if not line:
                continue
            try:
                feature = json.loads(line)
            except json.JSONDecodeError as error:
                raise ValueError(f"GeoJSONSeq invalide ligne {number}: {error}") from error
            if feature.get("type") != "Feature":
                raise ValueError(f"Objet GeoJSON inattendu ligne {number}.")
            yield feature

def load_candidates(manifest_path: Path) -> dict[tuple[str, str], dict[str, Any]]:
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    if manifest.get("scope") != "Niger only":
        raise ValueError("Le manifeste candidat doit être limité au Niger.")
    indexed = {}
    total = 0
    for chunk in manifest.get("chunks", []):
        path = manifest_path.parent / Path(chunk["path"]).name
        rows = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(rows, list) or len(rows) != int(chunk["count"]):
            raise ValueError(f"Lot candidat invalide: {path}")
        total += len(rows)
        for row in rows:
            identity = identity_from_values(row.get("osm_type"), row.get("osm_id"))
            if not identity:
                raise ValueError(f"Identité OSM invalide dans {path}: {row.get('id')}")
            if identity in indexed:
                raise ValueError(f"Identité candidate dupliquée: {identity}")
            indexed[identity] = row
    if total != int(manifest.get("record_count", -1)):
        raise ValueError("Total des lots différent du manifeste.")
    return indexed


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--candidates", type=Path, required=True, help="Manifeste UPK candidats")
    parser.add_argument("--hot-geojson", type=Path, required=True, help="Couche HOT exportée en GeoJSON/GeoJSONSeq")
    parser.add_argument("--layer", required=True, help="Nom de la couche HOT")
    parser.add_argument("--version", required=True, help="Version/date du snapshot HOT")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()

    candidates = load_candidates(args.candidates)
    hot_ids: set[tuple[str, str]] = set()
    missing_identity = 0
    duplicate_ids = 0
    features_read = 0
    for feature in iter_features(args.hot_geojson):
        features_read += 1
        identity = feature_identity(feature)
        if not identity:
            missing_identity += 1
            continue
        if identity in hot_ids:
            duplicate_ids += 1
        hot_ids.add(identity)

    matched = sorted(hot_ids & set(candidates))
    hot_only = sorted(hot_ids - set(candidates))
    candidate_only = sorted(set(candidates) - hot_ids)
    args.out.mkdir(parents=True, exist_ok=True)
    with (args.out / "hot-matches-upk-candidates.csv").open("w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle)
        writer.writerow(["osm_identity", "upk_candidate_id", "upk_name", "upk_category"])
        for kind, osm_id in matched:
            row = candidates[(kind, osm_id)]
            writer.writerow([f"{kind}:{osm_id}", row.get("id", ""), row.get("nom", ""), row.get("categorie_slug", "")])

    summary = {
        "source": "HOT",
        "layer": args.layer,
        "dataset_version": args.version,
        "matching_method": "exact OSM type + OSM ID only",
        "hot_features_read": features_read,
        "hot_unique_osm_identities": len(hot_ids),
        "hot_features_without_osm_identity": missing_identity,
        "duplicate_hot_identities": duplicate_ids,
        "upk_candidate_identities": len(candidates),
        "exact_matches": len(matched),
        "hot_identities_not_in_upk_candidates": len(hot_only),
        "upk_candidates_not_in_hot_layer": len(candidate_only),
        "name_or_coordinate_matching": False,
        "automatic_enrichment": False,
        "automatic_deletions": 0,
        "d1_reads": 0,
        "d1_writes": 0,
        "review_required_before_any_merge": True,
    }
    (args.out / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
