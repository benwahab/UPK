#!/usr/bin/env python3
"""Create a read-only qualitative profile of HOT priority layers and exact matches."""
from __future__ import annotations

import argparse
import collections
import csv
import json
from pathlib import Path
from typing import Any

LAYERS = ("populated_places", "health_facilities", "education_facilities", "financial_services")
TAG_FIELDS = {
    "populated_places": ("place", "landuse"),
    "health_facilities": ("amenity", "healthcare"),
    "education_facilities": ("amenity", "building"),
    "financial_services": ("amenity",),
}


def load_features(path: Path) -> list[dict[str, Any]]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    if payload.get("type") != "FeatureCollection" or not isinstance(payload.get("features"), list):
        raise ValueError(f"Invalid GeoJSON FeatureCollection: {path}")
    return payload["features"]


def counts(values: collections.Counter) -> dict[str, int]:
    return {str(k if k is not None else "(absent)"): v for k, v in sorted(values.items(), key=lambda x: (str(x[0] is None), str(x[0])))}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--data-dir", type=Path, default=Path("hot-ner-data"))
    parser.add_argument("--audit-dir", type=Path, default=Path("hot-ner-audit"))
    parser.add_argument("--out", type=Path, default=Path("hot-ner-audit/quality-profile.json"))
    args = parser.parse_args()

    report: dict[str, Any] = {
        "scope": "read-only qualitative QA; no enrichment or database access",
        "layers": [],
        "policy": "Exact OSM identity matches are candidates for review, never automatic merges.",
    }

    for layer in LAYERS:
        geojson = args.data_dir / layer / "extracted" / f"{layer}.geojson"
        features = load_features(geojson)
        geometry = collections.Counter()
        named = 0
        tag_counts = {field: collections.Counter() for field in TAG_FIELDS[layer]}
        identity_seen: set[str] = set()
        properties_by_identity = {}
        missing_identity = 0
        duplicate_identity = 0
        for feature in features:
            props = feature.get("properties") or {}
            geometry[(feature.get("geometry") or {}).get("type", "(absent)")] += 1
            named += bool(props.get("name") or props.get("name_fr") or props.get("name_en"))
            for field in TAG_FIELDS[layer]:
                tag_counts[field][props.get(field)] += 1
            osm_id = props.get("id")
            if not isinstance(osm_id, str) or "/" not in osm_id:
                missing_identity += 1
            elif osm_id in identity_seen:
                duplicate_identity += 1
            else:
                identity_seen.add(osm_id)
                properties_by_identity[osm_id] = props

        csv_path = args.audit_dir / layer / "hot-matches-upk-candidates.csv"
        with csv_path.open(encoding="utf-8", newline="") as handle:
            matches = list(csv.DictReader(handle))
        matched_categories = collections.Counter(row.get("upk_category") or "(absent)" for row in matches)
        matched_ids = {row.get("osm_identity", "").replace(":", "/", 1) for row in matches}
        unmatched = [feature for feature in features if (feature.get("properties") or {}).get("id") not in matched_ids]
        unmatched_geometry = collections.Counter((feature.get("geometry") or {}).get("type", "(absent)") for feature in unmatched)
        unmatched_named = sum(bool((feature.get("properties") or {}).get("name") or (feature.get("properties") or {}).get("name_fr") or (feature.get("properties") or {}).get("name_en")) for feature in unmatched)
        unmatched_tags = {field: collections.Counter((feature.get("properties") or {}).get(field) for feature in unmatched) for field in TAG_FIELDS[layer]}

        flags = []
        for row in matches:
            category = row.get("upk_category")
            osm_identity = row.get("osm_identity", "").replace(":", "/", 1)
            props = properties_by_identity.get(osm_identity, {})
            amenity = props.get("amenity")
            healthcare = props.get("healthcare")
            if layer == "health_facilities" and category == "administration" and healthcare == "blood_donation":
                flags.append({"osm_identity": row["osm_identity"], "candidate_category": category, "source_tags": {"healthcare": healthcare}, "reason": "blood_donation is not an administration facility"})
            elif layer == "financial_services" and category == "hotel" and amenity == "money_transfer":
                flags.append({"osm_identity": row["osm_identity"], "candidate_category": category, "source_tags": {"amenity": amenity}, "reason": "money_transfer is not a hotel"})
            elif layer == "education_facilities" and amenity == "library":
                flags.append({"osm_identity": row["osm_identity"], "candidate_category": category, "source_tags": {"amenity": amenity}, "reason": "library needs a dedicated category decision; do not assume it is a school"})
            elif layer == "populated_places":
                flags.append({"osm_identity": row["osm_identity"], "candidate_category": category, "source_tags": {"place": props.get("place"), "landuse": props.get("landuse")}, "reason": "cross-layer identity overlap; populated_places export is not a validated facility classification"})

        layer_report: dict[str, Any] = {
            "layer": layer,
            "features": len(features),
            "named_features": named,
            "geometry_types": counts(geometry),
            "tag_value_counts": {field: counts(counter) for field, counter in tag_counts.items()},
            "osm_identity_missing": missing_identity,
            "duplicate_osm_identity": duplicate_identity,
            "exact_upk_matches": len(matches),
            "matched_upk_categories": dict(matched_categories),
            "hot_features_without_upk_candidate_match": {
                "count": len(unmatched),
                "named_features": unmatched_named,
                "geometry_types": counts(unmatched_geometry),
                "tag_value_counts": {field: counts(counter) for field, counter in unmatched_tags.items()},
            },
            "manual_review_flags": flags,
            "manual_review_flag_count": len(flags),
        }
        if layer == "populated_places":
            place_tagged = sum(v for k, v in tag_counts["place"].items() if k is not None)
            residential = tag_counts["landuse"].get("residential", 0)
            layer_report["qualification"] = {
                "features_with_place_tag": place_tagged,
                "residential_landuse_features": residential,
                "meaning": "Mixed export containing place-tagged features and residential landuse polygons; not a clean settlement-only layer.",
                "decision": "Do not import as settlement records until a documented filter and INS administrative crosswalk are validated.",
            }
        report["layers"].append(layer_report)

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "status": "success",
        "layers_profiled": len(report["layers"]),
        "manual_review_flags": sum(x["manual_review_flag_count"] for x in report["layers"]),
        "output": str(args.out),
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
