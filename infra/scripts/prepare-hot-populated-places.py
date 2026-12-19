#!/usr/bin/env python3
"""Prepare a reviewed HOT Niger populated-places snapshot for D1 import.

This is a local preparation step only. It never writes to D1.
It keeps actual OSM place=* settlements and holds ambiguous/non-locality objects.
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import math
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

VERSION = "2026-12-01"
SOURCE = "HOT / OpenStreetMap"
LICENSE = "ODbL-1.0"
ATTRIBUTION = "© OpenStreetMap contributors"
SOURCE_URL = "https://production-raw-data-api.s3.amazonaws.com/ISO3/NER/populated_places/hotosm_ner_populated_places_osm_geojson.zip"
ALLOWED = {
    "city": "ville",
    "town": "ville",
    "village": "village",
    "hamlet": "hameau",
    "suburb": "quartier",
    "isolated_dwelling": "habitation_isolee",
}
# Exact same-name OSM nodes at the same position or within 12 m.
# Both sides are held: the source needs an on-map decision before either is preferred.
DUPLICATE_PAIRS = {
    frozenset(("node/12833711582", "node/12833670970")),
    frozenset(("node/12833785355", "node/12833796082")),
    frozenset(("node/12836312122", "node/12836259794")),
    frozenset(("node/473450562", "node/10716734213")),
    frozenset(("node/10716734139", "node/473450542")),
}

def normalize(value: str) -> str:
    value = value.lower().strip().replace("œ", "oe").replace("æ", "ae")
    value = unicodedata.normalize("NFKD", value)
    value = "".join(ch for ch in value if not unicodedata.combining(ch))
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9]+", " ", value)).strip()

def ring_centroid(ring):
    if len(ring) < 4:
        pts = ring[:-1] if ring and ring[0] == ring[-1] else ring
        if not pts:
            return None
        return (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))
    area2 = cx = cy = 0.0
    for a, b in zip(ring, ring[1:]):
        cross = a[0] * b[1] - b[0] * a[1]
        area2 += cross
        cx += (a[0] + b[0]) * cross
        cy += (a[1] + b[1]) * cross
    if abs(area2) < 1e-14:
        pts = ring[:-1] if ring[0] == ring[-1] else ring
        return (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))
    return (cx / (3 * area2), cy / (3 * area2))

def geometry_point(geometry):
    kind = geometry.get("type")
    coords = geometry.get("coordinates")
    if kind == "Point":
        return (float(coords[0]), float(coords[1]))
    if kind == "Polygon":
        return ring_centroid(coords[0]) if coords else None
    if kind == "MultiPolygon":
        candidates = []
        for polygon in coords or []:
            if polygon:
                ring = polygon[0]
                point = ring_centroid(ring)
                area = abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:]))) if len(ring) > 1 else 0
                if point:
                    candidates.append((area, point))
        return max(candidates, key=lambda item: item[0])[1] if candidates else None
    return None

def haversine_m(a, b):
    lon1, lat1 = a
    lon2, lat2 = b
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 6371000 * 2 * math.asin(math.sqrt(h))

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--source-file", type=Path, required=True)
    parser.add_argument("--output-dir", type=Path, required=True)
    parser.add_argument("--chunk-size", type=int, default=1000)
    parser.add_argument("--report", type=Path, required=True)
    args = parser.parse_args()

    payload = json.loads(args.source_file.read_text(encoding="utf-8"))
    if payload.get("type") != "FeatureCollection" or not isinstance(payload.get("features"), list):
        raise SystemExit("GeoJSON HOT invalide : FeatureCollection attendue.")
    features = payload["features"]
    if len(features) != 110210:
        raise SystemExit(f"Snapshot inattendu : {len(features)} objets au lieu de 110210.")

    seen = set()
    selected = []
    holds = Counter()
    duplicate_ids = set().union(*map(set, DUPLICATE_PAIRS))
    type_counts = Counter()
    geometry_counts = Counter()

    for feature in features:
        props = feature.get("properties") or {}
        identity = str(props.get("id") or "")
        if not re.fullmatch(r"(node|way|relation)/\d+", identity):
            holds["identité OSM absente/invalide"] += 1
            continue
        if identity in seen:
            raise SystemExit(f"Identité OSM dupliquée dans l'archive : {identity}")
        seen.add(identity)

        place_type = props.get("place")
        name = (props.get("name") or props.get("name_fr") or props.get("name_latin") or "").strip()
        if not name:
            holds["sans nom"] += 1
            continue
        if place_type not in ALLOWED:
            holds["nom présent mais place=* non reconnu (pas une localité classée)"] += 1
            continue
        if identity in duplicate_ids:
            holds["doublon spatial même nom à arbitrer"] += 1
            continue

        required = ("adm1_pcode", "adm1_name", "adm2_pcode", "adm2_name", "adm3_pcode", "adm3_name")
        if any(not props.get(key) for key in required):
            holds["code administratif HOT manquant"] += 1
            continue
        if not all(re.fullmatch(r"NE\d{3,9}", str(props[key])) for key in ("adm1_pcode", "adm2_pcode", "adm3_pcode")):
            holds["code administratif HOT invalide"] += 1
            continue

        geometry = feature.get("geometry") or {}
        point = geometry_point(geometry)
        if not point:
            holds["géométrie non exploitable"] += 1
            continue
        lon, lat = point
        if not (-90 <= lat <= 90 and -180 <= lon <= 180) or not (11 <= lat <= 24 and 0 <= lon <= 16.5):
            holds["coordonnées hors Niger / invalides"] += 1
            continue

        osm_type, osm_id = identity.split("/", 1)
        population = props.get("population")
        try:
            population = int(population) if population is not None else None
            if population is not None and population <= 0:
                population = None
        except (TypeError, ValueError):
            population = None

        selected.append({
            "id": f"localite_osm_{osm_type}_{osm_id}",
            "code_geographique": f"OSM:{osm_type}:{osm_id}",
            "nom": name,
            "nom_normalise": normalize(name),
            "type_administratif": ALLOWED[place_type],
            "statut_administratif": None,
            "departement_nom_source": props["adm2_name"],
            "commune_nom_source": props["adm3_name"],
            "arrondissement_nom_source": None,
            "arrondissement_id": None,
            "latitude": round(lat, 7),
            "longitude": round(lon, 7),
            "population": population,
            "source": SOURCE,
            "source_url": f"https://www.openstreetmap.org/{osm_type}/{osm_id}",
            "licence_source": LICENSE,
            "dataset_version": VERSION,
            "importe_le": "2026-12-19T00:00:00Z",
            "osm_type": osm_type,
            "osm_id": osm_id,
            "osm_place_type": place_type,
            "region_code": props["adm1_pcode"],
            "region_name": props["adm1_name"],
            "departement_code": props["adm2_pcode"],
            "commune_code": props["adm3_pcode"],
            "geometry_type": geometry.get("type") or "unknown",
            "source_tags": json.dumps({"place": place_type, "source": props.get("source")}, ensure_ascii=False, separators=(",", ":")),
        })
        type_counts[place_type] += 1
        geometry_counts[geometry.get("type") or "unknown"] += 1

    # Guard against same-name, near-identical records not in the reviewed duplicate list.
    by_name = defaultdict(list)
    for row in selected:
        by_name[row["nom_normalise"]].append(row)
    for name, rows in by_name.items():
        for i, first in enumerate(rows):
            for second in rows[i + 1:]:
                if haversine_m((first["longitude"], first["latitude"]),
                               (second["longitude"], second["latitude"])) < 12:
                    raise SystemExit(
                        f"Doublon spatial non arbitré (<12 m) : {name}: "
                        f"{first['osm_type']}/{first['osm_id']} et {second['osm_type']}/{second['osm_id']}"
                    )

    if len(selected) != 20274:
        raise SystemExit(f"Nombre prêt inattendu : {len(selected)} au lieu de 20274.")

    args.output_dir.mkdir(parents=True, exist_ok=True)
    for old in args.output_dir.glob("part-*.json"):
        old.unlink()
    for start in range(0, len(selected), args.chunk_size):
        part = selected[start:start + args.chunk_size]
        target = args.output_dir / f"part-{start // args.chunk_size + 1:03d}.json"
        target.write_text(json.dumps(part, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")

    summary = {
        "dataset": "HOT Niger populated_places",
        "dataset_version": VERSION,
        "source_url": SOURCE_URL,
        "source_archive_sha256": "c583a3aad74e2330aeb2512899266d943acfd5b919d50415d247641217b4b1a5",
        "license": LICENSE,
        "attribution": ATTRIBUTION,
        "features_read": len(features),
        "named_features": sum(bool((f.get("properties") or {}).get("name")) for f in features),
        "eligible_localities": len(selected),
        "held_by_reason": dict(holds),
        "type_counts": dict(type_counts),
        "geometry_counts": dict(geometry_counts),
        "chunks": (len(selected) + args.chunk_size - 1) // args.chunk_size,
        "records_per_chunk": args.chunk_size,
        "exact_osm_identity_unique": len(seen) == len(features),
        "duplicate_names_are_preserved": True,
        "duplicate_pairs_held": sorted([sorted(pair) for pair in DUPLICATE_PAIRS]),
        "production_d1_touched": False,
    }
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
