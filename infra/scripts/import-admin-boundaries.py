#!/usr/bin/env python3
"""Prépare l'import des limites administratives officielles COD-AB.

Les fichiers sont les GeoJSON ADM0-ADM3 publiés par HDX pour le Niger, le
Mali et le Burkina Faso. Les producteurs sont les instituts géographiques
nationaux (IGNN, IGM, IGB). Le script simplifie les géométries pour rester
sous la limite d'une instruction D1, puis génère des INSERT idempotents.

Usage :
  python3 infra/scripts/import-admin-boundaries.py \
    --source-dir /tmp/upk-admin-cod --out /tmp/upk-admin-sql
"""

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import math
import urllib.request
import zipfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SNAPSHOT = "2026-12-01"
LICENCE = "CC BY-IGO"
ATTRIBUTION = "Source : autorités nationales, COD-AB publié par OCHA HDX"

COUNTRIES = {
    "NE": {
        "iso": "ner",
        "provider": "IGNN",
        "source_url": "https://data.humdata.org/dataset/cod-ab-ner",
        "resource_url": "https://data.humdata.org/dataset/c0e0998c-b45a-4aea-ac06-c1de1d94e596/resource/52a76bdf-7c22-43d4-9e2d-bad40351007c/download/ner_admin_boundaries.geojson.zip",
        "dataset_version": "2023-07-20-v02",
        "levels": (0, 1, 2, 3),
    },
    "ML": {
        "iso": "mli",
        "provider": "IGM",
        "source_url": "https://data.humdata.org/dataset/cod-ab-mli",
        "resource_url": "https://data.humdata.org/dataset/d2ec62bb-5a93-436d-8297-88b3ee9b6818/resource/f5502554-402b-405b-8967-8182d306a4d1/download/mli_admin_boundaries.geojson.zip",
        "dataset_version": "2025-09-04-v03",
        "levels": (0, 1, 2),
    },
    "BF": {
        "iso": "bfa",
        "provider": "IGB",
        "source_url": "https://data.humdata.org/dataset/cod-ab-bfa",
        "resource_url": "https://data.humdata.org/dataset/2940ed80-4b69-4b98-abaf-af79088852c5/resource/612520fc-1223-4dc2-bf60-a1e9a0e8c42c/download/bfa_admin_boundaries.geojson.zip",
        "dataset_version": "2025-08-01-v03",
        "levels": (0, 1, 2, 3),
    },
}

TOLERANCE_BY_LEVEL = {0: 0.002, 1: 0.001, 2: 0.0005, 3: 0.0003}


def load_module(path: Path, name: str):
    spec = importlib.util.spec_from_file_location(name, path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Module introuvable : {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


BENIN = load_module(ROOT / "infra/scripts/import-benin-ign.py", "upk_benin_ign")


def download_sources(source_dir: Path) -> None:
    source_dir.mkdir(parents=True, exist_ok=True)
    for config in COUNTRIES.values():
        archive = source_dir / f"{config['iso']}.zip"
        request = urllib.request.Request(
            config["resource_url"],
            headers={"User-Agent": "UPK-data-import/1.0 (COD-AB attribution: OCHA HDX)"},
        )
        with urllib.request.urlopen(request, timeout=300) as response:
            archive.write_bytes(response.read())
        with zipfile.ZipFile(archive) as bundle:
            bundle.extractall(source_dir / config["iso"])


def sql(value: object) -> str:
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "1" if value else "0"
    if isinstance(value, (int, float)):
        return str(value)
    return "'" + str(value).replace("'", "''") + "'"


def distance_to_segment(point: list[float], start: list[float], end: list[float]) -> float:
    x, y = point[0], point[1]
    x1, y1 = start[0], start[1]
    x2, y2 = end[0], end[1]
    dx, dy = x2 - x1, y2 - y1
    if dx == 0 and dy == 0:
        return math.hypot(x - x1, y - y1)
    ratio = ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)
    ratio = max(0.0, min(1.0, ratio))
    return math.hypot(x - (x1 + ratio * dx), y - (y1 + ratio * dy))


def simplify_points(points: list[list[float]], tolerance: float) -> list[list[float]]:
    if len(points) <= 2:
        return points
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        start, end = stack.pop()
        farthest = 0.0
        farthest_index = -1
        for index in range(start + 1, end):
            distance = distance_to_segment(points[index], points[start], points[end])
            if distance > farthest:
                farthest = distance
                farthest_index = index
        if farthest > tolerance and farthest_index > 0:
            keep[farthest_index] = True
            stack.append((start, farthest_index))
            stack.append((farthest_index, end))
    return [point for point, kept in zip(points, keep) if kept]


def simplify_ring(ring: list[list[float]], tolerance: float) -> list[list[float]]:
    if len(ring) <= 4:
        return ring
    closed = ring[0] == ring[-1]
    points = ring[:-1] if closed else ring
    simplified = simplify_points(points, tolerance)
    if len(simplified) < 3:
        simplified = points[:3]
    return simplified + [simplified[0]] if closed else simplified


def simplify_geometry(geometry: dict, tolerance: float) -> dict:
    if geometry.get("type") == "Polygon":
        return {
            "type": "Polygon",
            "coordinates": [simplify_ring(ring, tolerance) for ring in geometry["coordinates"]],
        }
    if geometry.get("type") == "MultiPolygon":
        return {
            "type": "MultiPolygon",
            "coordinates": [
                [simplify_ring(ring, tolerance) for ring in polygon]
                for polygon in geometry["coordinates"]
            ],
        }
    raise ValueError(f"Géométrie non supportée : {geometry.get('type')}")


def geometry_bbox(geometry: dict) -> tuple[float, float, float, float]:
    coordinates = geometry["coordinates"]
    rings = coordinates if geometry["type"] == "Polygon" else [
        ring for polygon in coordinates for ring in polygon
    ]
    points = [point for ring in rings for point in ring]
    if not points:
        raise ValueError("Géométrie vide.")
    latitudes = [point[1] for point in points]
    longitudes = [point[0] for point in points]
    return min(latitudes), min(longitudes), max(latitudes), max(longitudes)


def stable_id(country_code: str, level: int, code: str | None, name: str, parent_id: str | None) -> str:
    suffix = code.lower() if code else hashlib.sha1(f"{parent_id}|{name}".encode()).hexdigest()[:12]
    return f"{country_code.lower()}-adm{level}-{suffix}"


def feature_name(properties: dict, level: int) -> str:
    for key in (f"adm{level}_name", f"adm{level}_name1", f"adm{level}_ref_name"):
        value = properties.get(key)
        if value:
            return str(value).strip()
    raise ValueError(f"Nom ADM{level} manquant : {properties}")


def feature_code(properties: dict, level: int) -> str | None:
    value = properties.get(f"adm{level}_pcode")
    return str(value).strip() if value else None


def feature_parent_code(properties: dict, level: int) -> str | None:
    if level == 0:
        return None
    value = properties.get(f"adm{level - 1}_pcode")
    return str(value).strip() if value else None


def build_boundaries(country_code: str, config: dict, source_dir: Path) -> tuple[list[dict], dict]:
    records: list[dict] = []
    counts: dict[str, int] = {}
    for level in config["levels"]:
        path = source_dir / config["iso"] / f"{config['iso']}_admin{level}.geojson"
        data = json.loads(path.read_text(encoding="utf-8"))
        if data.get("type") != "FeatureCollection":
            raise ValueError(f"{path} n'est pas une FeatureCollection.")
        features = data.get("features") or []
        if not features:
            raise ValueError(f"{path} ne contient aucune entité.")
        counts[f"ADM{level}"] = len(features)
        tolerance = TOLERANCE_BY_LEVEL[level]
        for feature in features:
            properties = feature.get("properties") or {}
            name = feature_name(properties, level)
            code = feature_code(properties, level)
            parent_code = feature_parent_code(properties, level)
            parent_id = None
            if parent_code is not None:
                parent_id = stable_id(country_code, level - 1, parent_code, parent_code, None)
            geometry = simplify_geometry(feature["geometry"], tolerance)
            min_lat, min_lon, max_lat, max_lon = geometry_bbox(geometry)
            records.append({
                "id": stable_id(country_code, level, code, name, parent_id),
                "country_code": country_code,
                "level": f"ADM{level}",
                "code": code,
                "name": name,
                "name_normalise": BENIN.normalize(name),
                "parent_id": parent_id,
                "geometry_json": json.dumps(geometry, ensure_ascii=False, separators=(",", ":")),
                "bbox_min_lat": min_lat,
                "bbox_min_lon": min_lon,
                "bbox_max_lat": max_lat,
                "bbox_max_lon": max_lon,
                "source": f"COD-AB {config['provider']}",
                "licence": LICENCE,
                "dataset_version": config["dataset_version"],
                "imported_at": SNAPSHOT + "T00:00:00.000Z",
            })
    return records, counts


def boundary_sql(record: dict) -> str:
    fields = (
        "id", "country_code", "level", "code", "name", "name_normalise", "parent_id",
        "geometry_json", "bbox_min_lat", "bbox_min_lon", "bbox_max_lat", "bbox_max_lon",
        "source", "licence", "dataset_version", "imported_at",
    )
    values = ", ".join(sql(record[field]) for field in fields)
    return (
        f"INSERT INTO admin_boundaries ({', '.join(fields)}) VALUES ({values}) "
        "ON CONFLICT(id) DO UPDATE SET code=excluded.code, name=excluded.name, "
        "name_normalise=excluded.name_normalise, parent_id=excluded.parent_id, "
        "geometry_json=excluded.geometry_json, bbox_min_lat=excluded.bbox_min_lat, "
        "bbox_min_lon=excluded.bbox_min_lon, bbox_max_lat=excluded.bbox_max_lat, "
        "bbox_max_lon=excluded.bbox_max_lon, source=excluded.source, licence=excluded.licence, "
        "dataset_version=excluded.dataset_version, imported_at=excluded.imported_at;"
    )


def run_sql(country_code: str, config: dict, counts: dict) -> tuple[str, str]:
    run_id = f"cod-ab-{country_code.lower()}-{config['dataset_version']}"
    total = sum(counts.values())
    insert = (
        "INSERT INTO data_import_runs (id,country_code,provider,dataset,dataset_version,source_url,licence,attribution,started_at,records_read,status) "
        f"VALUES ({sql(run_id)},{sql(country_code)},{sql(config['provider'])},{sql('COD-AB')},"
        f"{sql(config['dataset_version'])},{sql(config['source_url'])},{sql(LICENCE)},{sql(ATTRIBUTION)},"
        f"{sql(SNAPSHOT + 'T00:00:00.000Z')},{total},'running') "
        "ON CONFLICT(id) DO UPDATE SET started_at=excluded.started_at, records_read=excluded.records_read, status='running';"
    )
    update = (
        "UPDATE data_import_runs SET completed_at="
        f"{sql(SNAPSHOT + 'T00:00:00.000Z')}, records_inserted={total}, status='validated' "
        f"WHERE id={sql(run_id)};"
    )
    return insert, update


def write_chunks(out_dir: Path, prefix: str, statements: list[str], max_bytes: int = 350_000) -> list[Path]:
    out_dir.mkdir(parents=True, exist_ok=True)
    for old in out_dir.glob(f"{prefix}-*.sql"):
        old.unlink()
    chunks: list[str] = []
    current: list[str] = []
    current_bytes = 0
    for statement in statements:
        size = len(statement.encode("utf-8")) + 1
        if current and current_bytes + size > max_bytes:
            chunks.append("\n".join(current) + "\n")
            current, current_bytes = [], 0
        current.append(statement)
        current_bytes += size
    if current:
        chunks.append("\n".join(current) + "\n")
    paths: list[Path] = []
    for index, content in enumerate(chunks):
        path = out_dir / f"{prefix}-{index:03d}.sql"
        path.write_text(content, encoding="utf-8")
        paths.append(path)
    return paths


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source-dir", type=Path, default=Path("/tmp/upk-admin-cod"))
    parser.add_argument("--out", type=Path, default=Path("/tmp/upk-admin-sql"))
    parser.add_argument("--download", action="store_true")
    args = parser.parse_args()
    if args.download:
        download_sources(args.source_dir)

    report: dict = {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
        "licence": LICENCE,
        "attribution": ATTRIBUTION,
        "countries": {},
    }
    all_paths: list[str] = []
    for country_code, config in COUNTRIES.items():
        records, counts = build_boundaries(country_code, config, args.source_dir)
        if len({record["id"] for record in records}) != len(records):
            raise ValueError(f"Identifiants dupliqués pour {country_code}.")
        run_insert, run_update = run_sql(country_code, config, counts)
        statements = ["PRAGMA foreign_keys = ON;", run_insert]
        statements.extend(boundary_sql(record) for record in records)
        statements.append(run_update)
        paths = write_chunks(args.out, f"admin-{country_code.lower()}", statements)
        all_paths.extend(str(path) for path in paths)
        report["countries"][country_code] = {
            "provider": config["provider"],
            "dataset_version": config["dataset_version"],
            "counts": counts,
            "total": len(records),
            "chunks": len(paths),
        }
        print(f"{country_code}: {len(records)} limites, {len(paths)} fichiers SQL")

    report["sql_chunks"] = all_paths
    (args.out / "quality-report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps(report["countries"], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
