#!/usr/bin/env python3
"""Convert an OSM GeoJSON export into a review-only UPK Niger snapshot.

Input is produced by:
  osmium export niger-latest.osm.pbf -o niger.geojson
This script never writes SQL, accesses D1, or modifies the current seed.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
import re
import unicodedata
from collections import Counter
from datetime import date, datetime, timezone
from itertools import chain
from pathlib import Path
from typing import Any

# Broad guard box for Niger; the review pipeline also validates it.
NIGER_BOUNDS = (11.0, 24.0, 0.0, 16.5)
CHUNK_SIZE = 700

# Deliberately explicit mappings. Unknown or ambiguous tags are not guessed.
TAG_RULES: tuple[tuple[str, str, frozenset[str]], ...] = (
    ("amenity", "pharmacie", frozenset({"pharmacy"})),
    ("healthcare", "pharmacie", frozenset({"pharmacy"})),
    ("amenity", "poste-sante", frozenset({"health_post"})),
    ("healthcare", "poste-sante", frozenset({"health_post"})),
    ("amenity", "sante", frozenset({"hospital", "clinic", "doctors", "dentist"})),
    ("healthcare", "sante", frozenset({"hospital", "clinic", "doctor", "dentist", "centre"})),
    ("amenity", "point-eau", frozenset({"drinking_water", "water_point", "fountain", "watering_place"})),
    ("amenity", "restaurant", frozenset({"restaurant", "cafe", "fast_food", "food_court", "ice_cream"})),
    ("tourism", "hotel", frozenset({"hotel", "guest_house", "hostel", "motel", "apartment"})),
    ("tourism", "tourisme", frozenset({"attraction", "camp_site"})),
    ("historic", "patrimoine", frozenset({"ruins", "archaeological_site", "monument", "memorial", "castle", "city_gate"})),
    ("amenity", "banque", frozenset({"bank"})),
    ("amenity", "transfert-argent", frozenset({"money_transfer", "bureau_de_change"})),
    ("amenity", "distributeur", frozenset({"atm"})),
    ("amenity", "parking", frozenset({"parking", "motorcycle_parking"})),
    ("amenity", "toilettes", frozenset({"toilets"})),
    ("amenity", "station-service", frozenset({"fuel"})),
    ("shop", "garage", frozenset({"car_repair", "tyres", "car_parts"})),
    ("craft", "garage", frozenset({"car_repair", "mechanic"})),
    ("amenity", "ecole", frozenset({"school", "college", "university", "kindergarten", "library"})),
    ("amenity", "marche", frozenset({"marketplace"})),
    ("office", "ong-association", frozenset({"ngo", "association", "foundation"})),
    ("office", "administration", frozenset({"government", "administrative"})),
    ("amenity", "administration", frozenset({"townhall", "courthouse", "post_office", "police", "fire_station"})),
    ("shop", "commerce", frozenset({"*"})),
    ("amenity", "transport", frozenset({"bus_station", "bus_stop", "taxi", "ferry_terminal"})),
    ("public_transport", "transport", frozenset({"station", "platform", "stop_position"})),
    ("leisure", "loisirs", frozenset({"park", "sports_centre", "stadium", "playground", "swimming_pool", "garden"})),
    ("office", "services-professionnels", frozenset({"lawyer", "accountant", "architect", "company", "consulting", "estate_agent"})),
    ("amenity", "lieu-culte", frozenset({"place_of_worship"})),
    # Additional explicit HOT Niger mappings, limited to existing UPK categories.
    ("amenity", "centre-formation", frozenset({"driving_school"})),
    ("amenity", "loisirs", frozenset({"community_centre", "arts_centre", "theatre", "cinema"})),
    ("amenity", "ong-association", frozenset({"social_centre"})),
    ("amenity", "maquis", frozenset({"bar"})),
    ("amenity", "patrimoine", frozenset({"grave_yard"})),
    ("amenity", "transfert-argent", frozenset({"mobile_money_agent"})),
    ("healthcare", "laboratoire-analyses", frozenset({"laboratory", "sample_collection"})),
    ("healthcare", "sante", frozenset({"blood_donation"})),
    ("healthcare", "maternite", frozenset({"birthing_centre"})),
    ("healthcare", "cabinet-medical", frozenset({"dentist"})),
    ("tourism", "tourisme", frozenset({"museum", "gallery", "viewpoint"})),
    ("tourism", "patrimoine", frozenset({"artwork"})),
    ("historic", "patrimoine", frozenset({"fort", "battlefield", "tomb", "wayside_shrine", "technical_monument"})),
    ("aeroway", "transport", frozenset({"aerodrome", "helipad"})),
)

def normalize(value: str) -> str:
    value = value.lower().strip().replace("œ", "oe").replace("æ", "ae")
    value = unicodedata.normalize("NFKD", value)
    value = "".join(char for char in value if not unicodedata.combining(char))
    value = re.sub(r"[^a-z0-9]+", " ", value)
    return re.sub(r"\s+", " ", value).strip()

def category_for(tags: dict[str, Any]) -> str | None:
    for key, category, accepted in TAG_RULES:
        value = str(tags.get(key, "")).lower()
        if value and (value in accepted or "*" in accepted):
            return category
    return None

def polygon_centroid(ring: list[list[float]]) -> tuple[float, float] | None:
    if len(ring) < 4:
        return None
    area2 = cx = cy = 0.0
    for a, b in zip(ring, ring[1:]):
        cross = a[0] * b[1] - b[0] * a[1]
        area2 += cross
        cx += (a[0] + b[0]) * cross
        cy += (a[1] + b[1]) * cross
    if abs(area2) < 1e-14:
        points = ring[:-1] if ring[0] == ring[-1] else ring
        return (sum(p[0] for p in points) / len(points), sum(p[1] for p in points) / len(points))
    return (cx / (3 * area2), cy / (3 * area2))

def geometry_point(geometry: dict[str, Any]) -> tuple[float, float] | None:
    kind, coords = geometry.get("type"), geometry.get("coordinates")
    if kind == "Point":
        return float(coords[0]), float(coords[1])
    if kind == "Polygon":
        return polygon_centroid(coords[0])
    if kind == "MultiPolygon":
        candidates = [polygon_centroid(poly[0]) for poly in coords if poly]
        candidates = [p for p in candidates if p is not None]
        if not candidates:
            return None
        return (sum(p[0] for p in candidates) / len(candidates),
                sum(p[1] for p in candidates) / len(candidates))
    if kind == "LineString" and coords:
        mid = coords[len(coords) // 2]
        return float(mid[0]), float(mid[1])
    return None

def feature_identity(feature: dict[str, Any]) -> tuple[str, str] | None:
    props = feature.get("properties") or {}
    osm_type = str(props.get("type") or props.get("@type") or "")
    osm_id = props.get("id") or props.get("@id")
    if isinstance(osm_id, str) and "/" in osm_id:
        maybe_type, maybe_id = osm_id.split("/", 1)
        if maybe_type in {"node", "way", "relation"} and maybe_id.isdigit():
            return maybe_type, maybe_id
    if osm_type in {"node", "way", "relation"} and str(osm_id).isdigit():
        return osm_type, str(osm_id)
    return None

def sensitive_location_reason(tags: dict[str, Any]) -> str | None:
    """Hold displacement/protection locations out of ordinary public place candidates."""
    if (str(tags.get("amenity", "")).lower() in {"refugee_site", "refugee_camp"}
            or str(tags.get("refugee", "")).lower() in {"yes", "designated"}
            or str(tags.get("social_facility", "")).lower() in {"shelter", "refugee_shelter"}):
        return "lieu_sensible_revue_confidentialite"
    return None

def make_record(feature: dict[str, Any], snapshot: str) -> tuple[dict[str, Any] | None, str | None]:
    props = feature.get("properties") or {}
    tags = props.get("tags") if isinstance(props.get("tags"), dict) else props
    identity = feature_identity(feature)
    if not identity:
        return None, "identite_osm_absente"
    sensitive_reason = sensitive_location_reason(tags)
    if sensitive_reason:
        return None, sensitive_reason
    category = category_for(tags)
    if not category:
        return None, "categorie_non_mappee"
    name = tags.get("name:fr") or tags.get("name") or tags.get("official_name")
    name_is_missing = not name or not str(name).strip()
    category_labels = {
        "pharmacie": "Pharmacie", "poste-sante": "Poste de santé", "sante": "Établissement de santé",
        "point-eau": "Point d’eau", "restaurant": "Restaurant", "hotel": "Hébergement",
        "tourisme": "Site touristique", "patrimoine": "Site patrimonial", "banque": "Banque",
        "transfert-argent": "Service de transfert d’argent", "distributeur": "Distributeur automatique",
        "parking": "Parking", "toilettes": "Toilettes", "station-service": "Station-service",
        "garage": "Garage", "ecole": "Établissement scolaire", "marche": "Marché",
        "ong-association": "Association", "administration": "Service administratif",
        "commerce": "Commerce", "transport": "Arrêt ou service de transport",
        "loisirs": "Lieu de loisirs", "services-professionnels": "Service professionnel",
        "lieu-culte": "Lieu de culte",
    }
    display_name = str(name).strip() if not name_is_missing else f"{category_labels.get(category, 'Lieu')} sans nom"
    point = geometry_point(feature.get("geometry") or {})
    if not point:
        return None, "geometrie_non_prise_en_charge"
    lon, lat = point
    south, north, west, east = NIGER_BOUNDS
    if not (west <= lon <= east and south <= lat <= north):
        return None, "hors_zone_de_controle_niger"
    osm_type, osm_id = identity
    record_id = f"osm_{osm_type}_{osm_id}"
    suburb = (tags.get("addr:suburb") or tags.get("addr:neighbourhood")
              or tags.get("addr:quarter") or tags.get("addr:district"))
    address = tags.get("addr:full")
    if not address:
        parts = [tags.get(f"addr:{key}") for key in ("housenumber", "street", "place", "city")]
        address = ", ".join(str(part) for part in parts if part) or None
    phone = tags.get("contact:phone") or tags.get("phone")
    website = tags.get("contact:website") or tags.get("website")
    opening = tags.get("opening_hours")
    record = {
        "id": record_id, "nom": display_name, "nom_normalise": normalize(display_name),
        "nom_absent": name_is_missing,
        "categorie_slug": category, "latitude": round(lat, 7), "longitude": round(lon, 7),
        "osm_id": osm_id, "osm_type": osm_type, "country": "niger", "pays": "NE",
        # Administrative IDs deliberately remain null until matched against
        # verified UPK/COD-AB boundaries in a separate, reviewed operation.
        "region_id": None, "departement_id": None, "commune_id": None,
        "ville_zone_id": None, "quartier_id": None,
        "quartier": str(suburb).strip() if suburb else None,
        "quartier_normalise": normalize(str(suburb)) if suburb else None,
        "adresse": str(address).strip() if address else None,
        "telephone": str(phone).strip() if phone else None,
        "site_web": str(website).strip() if website else None,
        "horaires": str(opening).strip() if opening else None,
        "description": (tags.get("description") or tags.get("description:fr")
                        or ("Lieu identifié par OpenStreetMap, sans nom renseigné dans la source." if name_is_missing else None)),
        "source_url": f"https://www.openstreetmap.org/{osm_type}/{osm_id}",
        "osm_tags": json.dumps(tags, ensure_ascii=False, sort_keys=True, separators=(",", ":")),
        "importe_le": snapshot + "T00:00:00.000Z",
        "statut_publication": "en_attente",
        "statut_verification": "a_verifier",
        "source": "openstreetmap", "licence_source": "ODbL-1.0",
        "langue": "fr", "actif": 1, "gps_precision_m": None,
        "needs_admin_mapping": True,
    }
    return record, None

def iter_features(path: Path):
    """Read GeoJSON Text Sequences incrementally; accept FeatureCollection for tests."""
    with path.open("r", encoding="utf-8") as stream:
        first = stream.readline()
        if not first:
            return
        if first.lstrip().startswith("{") and '"FeatureCollection"' in first[:200]:
            # Compatibility path; the production workflow uses streaming GeoJSONSeq.
            data = json.loads(first + stream.read())
            features = data.get("features") if isinstance(data, dict) else None
            if not isinstance(features, list):
                raise ValueError("FeatureCollection GeoJSON invalide.")
            yield from features
            return
        for line_number, line in enumerate(chain((first,), stream), start=1):
            line = line.strip().lstrip("\x1e").strip()
            if not line:
                continue
            try:
                feature = json.loads(line)
            except json.JSONDecodeError as error:
                raise ValueError(f"GeoJSONSeq invalide à la ligne {line_number}: {error}") from error
            if feature.get("type") != "Feature":
                raise ValueError(f"Objet GeoJSON inattendu à la ligne {line_number}.")
            yield feature

def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", type=Path, required=True, help="GeoJSON from osmium export")
    parser.add_argument("--out", type=Path, required=True, help="New candidate snapshot directory")
    parser.add_argument("--snapshot", default=date.today().isoformat())
    args = parser.parse_args()
    date.fromisoformat(args.snapshot)
    features = iter_features(args.input)
    records: dict[str, dict[str, Any]] = {}
    skipped: Counter[str] = Counter()
    unmapped_tag_counts: Counter[str] = Counter()
    unnamed_category_counts: Counter[str] = Counter()
    unmapped_named_examples: list[dict[str, Any]] = []
    duplicates = 0
    features_read = 0
    for feature in features:
        features_read += 1
        props = feature.get("properties") or {}
        tags = props.get("tags") if isinstance(props.get("tags"), dict) else props
        sensitive_reason = sensitive_location_reason(tags)
        mapped_category = None if sensitive_reason else category_for(tags)
        name = tags.get("name:fr") or tags.get("name") or tags.get("official_name")
        if mapped_category is None and not sensitive_reason:
            for tag_key in ("amenity", "shop", "office", "tourism", "leisure", "healthcare", "craft", "public_transport", "railway", "emergency", "historic", "natural", "sport", "club"):
                tag_value = tags.get(tag_key)
                if tag_value:
                    unmapped_tag_counts[f"{tag_key}={str(tag_value).lower()}"] += 1
                    if name and len(unmapped_named_examples) < 50:
                        identity = feature_identity(feature)
                        unmapped_named_examples.append({
                            "name": str(name).strip(),
                            "osm_type": identity[0] if identity else None,
                            "osm_id": identity[1] if identity else None,
                            "tag": f"{tag_key}={str(tag_value).lower()}",
                        })
        elif not name or not str(name).strip():
            unnamed_category_counts[mapped_category] += 1
        record, reason = make_record(feature, args.snapshot)
        if reason:
            skipped[reason] += 1
            continue
        assert record is not None
        key = f"{record['osm_type']}:{record['osm_id']}"
        if key in records:
            duplicates += 1
            # Keep the feature with the richer tag set; never merge guessed values.
            if len(record["osm_tags"]) > len(records[key]["osm_tags"]):
                records[key] = record
        else:
            records[key] = record
    ordered = sorted(records.values(), key=lambda item: (item["osm_type"], int(item["osm_id"])))
    args.out.mkdir(parents=True, exist_ok=True)
    chunks = []
    for offset in range(0, len(ordered), CHUNK_SIZE):
        batch = ordered[offset:offset + CHUNK_SIZE]
        filename = f"places-{offset // CHUNK_SIZE + 1:02d}.json"
        (args.out / filename).write_text(json.dumps(batch, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
        chunks.append({"path": filename, "count": len(batch), "sha256": hashlib.sha256((args.out / filename).read_bytes()).hexdigest()})
    manifest = {
        "snapshot": args.snapshot, "scope": "Niger only", "source": "Geofabrik Niger OSM PBF",
        "source_url": "https://download.geofabrik.de/africa/niger-latest.osm.pbf",
        "licence": "ODbL-1.0", "attribution": "© les contributeurs OpenStreetMap",
        "record_count": len(ordered), "chunk_size": CHUNK_SIZE, "chunks": chunks,
        "administrative_mapping": "pending_review_no_ids_invented",
    }
    (args.out / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    report = {
        "snapshot": args.snapshot, "scope": "Niger only",
        "geojson_features_read": features_read, "candidate_records": len(ordered),
        "duplicate_osm_objects": duplicates, "skipped_by_reason": dict(sorted(skipped.items())),
        "category_counts": dict(sorted(Counter(r["categorie_slug"] for r in ordered).items())),
        "unmapped_tag_counts_top_100": dict(unmapped_tag_counts.most_common(100)),
        "unmapped_named_examples": unmapped_named_examples,
        "unnamed_category_counts": dict(sorted(unnamed_category_counts.items(), key=lambda item: str(item[0]))),
        "unnamed_records_created": sum(unnamed_category_counts.values()),
        "admin_mapping_pending": len(ordered), "automatic_d1_writes": 0,
        "automatic_deletions": 0, "manual_review_required": True,
    }
    (args.out / "review-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
