#!/usr/bin/env python3
"""Prépare l'import du référentiel officiel des localités du Bénin (IGN).

Télécharge le GeoJSON IGN (ou accepte un fichier local), valide les 5 291
points attendus et génère des SQL D1 idempotents. Les localités restent dans
le référentiel administratif : elles ne deviennent jamais des commerces UPK.
Aucune écriture distante ni aucun déploiement n'est effectué par ce script.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import unicodedata
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

SOURCE_URL = "https://ign.bj/donnees/localites-et-chefs-lieux-de-village/telecharger/8"
BOUNDARIES_URL = "https://ign.bj/donnees/limites-communales/telecharger/2"
ARRONDISSEMENTS_URL = "https://ign.bj/donnees/limites-des-arrondissements/telecharger/3"
SOURCE = "IGN Bénin"
LICENSE = "Licence Ouverte / Open Licence 2.0 (Etalab)"
ATTRIBUTION = "Source : IGN Bénin, Catalogue national de données géographiques"
VERSION = "2026-09-21"
EXPECTED_FEATURES = 5291
BOUNDS = {"min_lat": 6.0, "max_lat": 13.0, "min_lon": 0.5, "max_lon": 4.2}


def normalize(value: str) -> str:
    value = unicodedata.normalize("NFKD", value)
    value = "".join(ch for ch in value if not unicodedata.combining(ch))
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")


def sql(value: object) -> str:
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "1" if value else "0"
    if isinstance(value, (int, float)):
        return str(value)
    return "'" + str(value).replace("'", "''") + "'"


def stable_id(prefix: str, value: str) -> str:
    return prefix + hashlib.sha256(value.encode("utf-8")).hexdigest()[:20]


def load_geojson(path: Path | None, url: str) -> dict:
    if path is None:
        request = urllib.request.Request(
            url,
            headers={"User-Agent": "UPK-data-import/1.0 (open-data attribution: IGN Benin)"},
        )
        with urllib.request.urlopen(request, timeout=90) as response:
            payload = response.read()
    else:
        payload = path.read_bytes()
    data = json.loads(payload.decode("utf-8-sig"))
    if data.get("type") != "FeatureCollection" or not isinstance(data.get("features"), list):
        raise ValueError("GeoJSON invalide : FeatureCollection attendue.")
    return data


def point_in_ring(lon: float, lat: float, ring: list[list[float]]) -> bool:
    inside = False
    for index, point in enumerate(ring):
        next_point = ring[(index + 1) % len(ring)]
        x1, y1 = float(point[0]), float(point[1])
        x2, y2 = float(next_point[0]), float(next_point[1])
        if (y1 > lat) != (y2 > lat):
            crossing = (x2 - x1) * (lat - y1) / (y2 - y1) + x1
            if lon < crossing:
                inside = not inside
    return inside


def point_in_geometry(lon: float, lat: float, geometry: dict) -> bool:
    kind = geometry.get("type")
    coordinates = geometry.get("coordinates") or []
    polygons = [coordinates] if kind == "Polygon" else coordinates if kind == "MultiPolygon" else []
    for polygon in polygons:
        if not polygon or not point_in_ring(lon, lat, polygon[0]):
            continue
        if not any(point_in_ring(lon, lat, hole) for hole in polygon[1:]):
            return True
    return False


def geometry_bbox(geometry: dict) -> tuple[float, float, float, float]:
    coordinates = geometry.get("coordinates") or []
    points: list[list[float]] = []

    def walk(value: object) -> None:
        if isinstance(value, list) and len(value) >= 2 and all(isinstance(v, (int, float)) for v in value[:2]):
            points.append([float(value[0]), float(value[1])])
        elif isinstance(value, list):
            for item in value:
                walk(item)

    walk(coordinates)
    if not points:
        raise ValueError("Géométrie sans coordonnées.")
    lons = [point[0] for point in points]
    lats = [point[1] for point in points]
    return min(lats), min(lons), max(lats), max(lons)


def representative_point(geometry: dict) -> tuple[float, float]:
    kind = geometry.get("type")
    coordinates = geometry.get("coordinates") or []
    polygons = [coordinates] if kind == "Polygon" else coordinates if kind == "MultiPolygon" else []
    if not polygons:
        raise ValueError("Géométrie vide.")
    polygon = max(polygons, key=lambda item: len(item[0]) if item else 0)
    ring = polygon[0]
    lon = sum(float(point[0]) for point in ring) / len(ring)
    lat = sum(float(point[1]) for point in ring) / len(ring)
    if point_in_geometry(lon, lat, geometry):
        return lon, lat
    for point in ring:
        if point_in_geometry(float(point[0]), float(point[1]), geometry):
            return float(point[0]), float(point[1])
    return lon, lat


def find_containing(
    lon: float, lat: float, candidates: list[dict]
) -> dict | None:
    matches = [
        candidate
        for candidate in candidates
        if point_in_geometry(lon, lat, candidate["geometry"])
    ]
    if not matches:
        return None
    return min(matches, key=lambda item: item["area"])


def nearest_candidate(lon: float, lat: float, candidates: list[dict]) -> tuple[dict, float]:
    best = None
    best_distance = float("inf")
    for candidate in candidates:
        coordinates = candidate["geometry"].get("coordinates") or []
        stack = [coordinates]
        while stack:
            value = stack.pop()
            if isinstance(value, list) and len(value) >= 2 and all(isinstance(v, (int, float)) for v in value[:2]):
                dx = float(value[0]) - lon
                dy = float(value[1]) - lat
                distance = (dx * dx + dy * dy) ** 0.5
                if distance < best_distance:
                    best, best_distance = candidate, distance
            elif isinstance(value, list):
                stack.extend(value)
    if best is None:
        raise ValueError("Aucun arrondissement candidat.")
    return best, best_distance


def simplify_ring(ring: list[list[float]], tolerance: float) -> list[list[float]]:
    if len(ring) <= 4:
        return ring
    points = ring[:-1] if ring[0] == ring[-1] else ring[:]
    if len(points) <= 3:
        return ring

    def distance(point: list[float], start: list[float], end: list[float]) -> float:
        x, y = float(point[0]), float(point[1])
        x1, y1 = float(start[0]), float(start[1])
        x2, y2 = float(end[0]), float(end[1])
        dx, dy = x2 - x1, y2 - y1
        if dx == 0 and dy == 0:
            return ((x - x1) ** 2 + (y - y1) ** 2) ** 0.5
        return abs(dy * x - dx * y + x2 * y1 - y2 * x1) / ((dx * dx + dy * dy) ** 0.5)

    def simplify(sequence: list[list[float]]) -> list[list[float]]:
        if len(sequence) <= 2:
            return sequence
        start, end = sequence[0], sequence[-1]
        index, maximum = 0, -1.0
        for cursor in range(1, len(sequence) - 1):
            current = distance(sequence[cursor], start, end)
            if current > maximum:
                index, maximum = cursor, current
        if maximum <= tolerance:
            return [start, end]
        return simplify(sequence[: index + 1])[:-1] + simplify(sequence[index:])

    simplified = simplify(points)
    if simplified[0] != simplified[-1]:
        simplified.append(simplified[0])
    return simplified if len(simplified) >= 4 else ring


def simplify_geometry(geometry: dict, tolerance: float) -> dict:
    if tolerance <= 0:
        return geometry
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
    raise ValueError("Géométrie non supportée.")


def admin_boundary_sql(
    boundary_id: str,
    country_code: str,
    level: str,
    code: str,
    name: str,
    parent_id: str | None,
    geometry: dict,
    source: str,
    licence: str,
    version: str,
    imported_at: str,
    tolerance: float,
) -> str:
    simplified = simplify_geometry(geometry, tolerance)
    min_lat, min_lon, max_lat, max_lon = geometry_bbox(simplified)
    geometry_json = json.dumps(simplified, ensure_ascii=False, separators=(",", ":"))
    return (
        "INSERT INTO admin_boundaries (id,country_code,level,code,name,name_normalise,parent_id,geometry_json,"
        "bbox_min_lat,bbox_min_lon,bbox_max_lat,bbox_max_lon,source,licence,dataset_version,imported_at) VALUES ("
        + ",".join(sql(value) for value in (
            boundary_id, country_code, level, code, name, normalize(name), parent_id, geometry_json,
            min_lat, min_lon, max_lat, max_lon, source, licence, version, imported_at,
        ))
        + ") ON CONFLICT(id) DO UPDATE SET code=excluded.code,name=excluded.name,name_normalise=excluded.name_normalise,"
        "parent_id=excluded.parent_id,geometry_json=excluded.geometry_json,bbox_min_lat=excluded.bbox_min_lat,"
        "bbox_min_lon=excluded.bbox_min_lon,bbox_max_lat=excluded.bbox_max_lat,bbox_max_lon=excluded.bbox_max_lon,"
        "source=excluded.source,licence=excluded.licence,dataset_version=excluded.dataset_version,imported_at=excluded.imported_at;"
    )


def combine_polygons(geometries: list[dict]) -> dict:
    polygons: list[list[list[list[float]]]] = []
    for geometry in geometries:
        if geometry.get("type") == "Polygon":
            polygons.append(geometry["coordinates"])
        elif geometry.get("type") == "MultiPolygon":
            polygons.extend(geometry["coordinates"])
        else:
            raise ValueError("Géométrie non supportée.")
    return {"type": "MultiPolygon", "coordinates": polygons}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", type=Path, help="GeoJSON des 5 291 localités IGN")
    parser.add_argument("--boundaries", type=Path, help="GeoJSON des 77 limites communales IGN")
    parser.add_argument("--arrondissement-boundaries", type=Path, help="GeoJSON des 546 limites d’arrondissement IGN")
    parser.add_argument("--out", type=Path, default=Path("/tmp/upk-benin-ign"))
    parser.add_argument("--chunk", type=int, default=400)
    parser.add_argument("--allow-count-change", action="store_true")
    args = parser.parse_args()
    if args.chunk < 1:
        parser.error("--chunk doit être supérieur à zéro")

    data = load_geojson(args.input, SOURCE_URL)
    boundary_data = load_geojson(args.boundaries, BOUNDARIES_URL)
    boundary_features = boundary_data["features"]
    if len(boundary_features) != 77:
        raise ValueError(f"Le référentiel communal IGN contient {len(boundary_features)} communes, 77 attendues.")
    boundary_records: list[dict] = []
    for boundary in boundary_features:
        props = boundary.get("properties") or {}
        name = str(props.get("NAME1_") or "").strip()
        geometry = boundary.get("geometry") or {}
        if not name or geometry.get("type") not in ("Polygon", "MultiPolygon"):
            raise ValueError("Limite communale IGN invalide ou sans nom.")
        min_lat, min_lon, max_lat, max_lon = geometry_bbox(geometry)
        boundary_records.append({
            "name": name,
            "normalized": normalize(name),
            "geometry": geometry,
            "area": (max_lat - min_lat) * (max_lon - min_lon),
        })

    arrondissement_data = load_geojson(args.arrondissement_boundaries, ARRONDISSEMENTS_URL)
    arrondissement_features = arrondissement_data["features"]
    if len(arrondissement_features) != 546:
        raise ValueError(f"Le référentiel IGN contient {len(arrondissement_features)} arrondissements, 546 attendus.")
    arrondissement_records: list[dict] = []
    arrondissements: dict[str, dict] = {}
    for feature in arrondissement_features:
        props = feature.get("properties") or {}
        department = str(props.get("DEPARTEMEN") or "").strip()
        commune = str(props.get("COMMUNE") or "").strip()
        name = str(props.get("ARRONDISSE") or "").strip()
        geometry = feature.get("geometry") or {}
        key = "|".join((normalize(department), normalize(commune), normalize(name)))
        if not all((department, commune, name)) or geometry.get("type") not in ("Polygon", "MultiPolygon"):
            raise ValueError("Limite d’arrondissement IGN invalide ou incomplète.")
        if key in arrondissements:
            raise ValueError(f"Arrondissement IGN dupliqué : {key}")
        min_lat, min_lon, max_lat, max_lon = geometry_bbox(geometry)
        arrondissement_id = stable_id("bj-arr-", key)
        record = {
            "id": arrondissement_id,
            "key": key,
            "nom": name,
            "normalise": normalize(name),
            "commune": commune,
            "departement": department,
            "geometry": geometry,
            "area": (max_lat - min_lat) * (max_lon - min_lon),
            "commune_id": None,
        }
        arrondissement_records.append(record)
        arrondissements[arrondissement_id] = record

    # Les noms de communes diffèrent parfois entre le fichier des localités et
    # celui des limites (Boukombe/Boukoumbé, Dassa/Dassa-Zoumè...). On rattache
    # donc chaque polygone communal à l'arrondissement qui contient son point
    # représentatif, puis on construit la hiérarchie sur les noms officiels.
    commune_geometries: dict[str, dict] = {}
    for boundary in boundary_records:
        lon, lat = representative_point(boundary["geometry"])
        match = find_containing(lon, lat, arrondissement_records)
        if match is None:
            for ring in (
                boundary["geometry"]["coordinates"]
                if boundary["geometry"]["type"] == "Polygon"
                else [ring for polygon in boundary["geometry"]["coordinates"] for ring in polygon]
            ):
                for point in ring:
                    match = find_containing(float(point[0]), float(point[1]), arrondissement_records)
                    if match is not None:
                        break
                if match is not None:
                    break
        if match is None:
            raise ValueError(f"Commune IGN sans arrondissement contenant : {boundary['name']}")
        commune_key = normalize(match["departement"]) + "|" + normalize(match["commune"])
        boundary["commune_key"] = commune_key
        boundary["departement"] = match["departement"]
        boundary["commune"] = match["commune"]
        if commune_key in commune_geometries:
            raise ValueError(f"Deux polygones communaux pour {match['commune']}")
        commune_geometries[commune_key] = boundary["geometry"]

    departments: dict[str, dict] = {}
    communes: dict[str, dict] = {}
    for arr in arrondissement_records:
        department_key = normalize(arr["departement"])
        department_id = stable_id("bj-dep-", department_key)
        departments[department_key] = {
            "id": department_id,
            "adm1_id": stable_id("bj-adm1-", department_key),
            "name": arr["departement"],
        }
        commune_key = department_key + "|" + normalize(arr["commune"])
        if commune_key not in communes:
            communes[commune_key] = {
                "id": stable_id("bj-com-", commune_key),
                "name": arr["commune"],
                "department_id": department_id,
                "adm1_id": departments[department_key]["adm1_id"],
                "adm2_id": stable_id("bj-adm2-", commune_key),
                "geometry": commune_geometries.get(commune_key),
            }
        arr["commune_id"] = communes[commune_key]["id"]

    features = data["features"]
    if len(features) != EXPECTED_FEATURES and not args.allow_count_change:
        raise ValueError(
            f"Le jeu IGN contient {len(features)} entités, {EXPECTED_FEATURES} attendues. "
            "Inspecter le changement avant d'utiliser --allow-count-change."
        )

    now = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    run_id = "ign-bj-localites-" + VERSION
    localities: list[dict] = []
    rejected: list[dict] = []
    seen_codes: set[str] = set()

    for index, feature in enumerate(features):
        props = feature.get("properties") or {}
        geometry = feature.get("geometry") or {}
        coords = geometry.get("coordinates") or []
        try:
            lon, lat = float(coords[0]), float(coords[1])
            name = str(props.get("Nom_LOC") or "").strip()
            code = str(props.get("Code_GEO") or "").strip()
            kind = str(props.get("Type") or "LOCALITE").strip().upper()
            status = str(props.get("Statut_ADM") or "").strip() or None
            population = props.get("Population")
            population = int(population) if population not in (None, "") else None
            if not name or not code:
                raise ValueError("nom ou Code_GEO manquant")
            if code in seen_codes:
                raise ValueError("Code_GEO dupliqué")
            if not (BOUNDS["min_lon"] <= lon <= BOUNDS["max_lon"] and BOUNDS["min_lat"] <= lat <= BOUNDS["max_lat"]):
                raise ValueError("coordonnées hors emprise béninoise attendue")
            if not (-180 <= lon <= 180 and -90 <= lat <= 90):
                raise ValueError("coordonnées hors WGS84")
            arrondissement = find_containing(lon, lat, arrondissement_records)
            assignment = "polygon"
            if arrondissement is None:
                arrondissement, distance = nearest_candidate(lon, lat, arrondissement_records)
                if distance > 0.05:
                    raise ValueError("localité hors de tout arrondissement officiel IGN")
                assignment = "nearest"
            official_commune_key = (
                normalize(arrondissement["departement"])
                + "|"
                + normalize(arrondissement["commune"])
            )
            seen_codes.add(code)
        except (TypeError, ValueError, IndexError) as error:
            rejected.append({"feature_index": index, "reason": str(error)})
            continue

        localities.append({
            "id": stable_id("bj-loc-", code),
            "code": code,
            "name": name,
            "normalized": normalize(name),
            "kind": kind,
            "status": status,
            "department": arrondissement["departement"],
            "commune": arrondissement["commune"],
            "arrondissement": arrondissement["nom"],
            "arrondissement_id": arrondissement["id"],
            "commune_key": official_commune_key,
            "lat": lat,
            "lon": lon,
            "population": population,
            "assignment": assignment,
        })

    if len(departments) != 12 or len(communes) != 77 or len(arrondissements) != 546:
        raise ValueError(
            "Hiérarchie IGN inattendue : "
            f"{len(departments)} départements, {len(communes)} communes, "
            f"{len(arrondissements)} arrondissements (attendus : 12/77/546)."
        )

    if rejected:
        raise ValueError(f"{len(rejected)} entités rejetées : import bloqué. Premier cas : {rejected[0]}")
    if len(localities) != len(features):
        raise ValueError("Le nombre de localités validées ne correspond pas au GeoJSON.")
    if len(localities) != len(seen_codes):
        raise ValueError("Des codes géographiques ne sont pas uniques.")
    if any(loc["arrondissement_id"] not in arrondissements for loc in localities):
        raise ValueError("Une localité ne correspond pas à un arrondissement IGN officiel.")
    if any(commune["geometry"] is None for commune in communes.values()):
        raise ValueError("Une commune officielle n'a pas de polygone IGN.")

    statements: list[str] = [
        "PRAGMA foreign_keys = ON;",
        "INSERT INTO countries (code, nom, phone_prefix, source, licence, updated_at) "
        f"VALUES ('BJ','Bénin','229',{sql(SOURCE)},{sql(LICENSE)},{sql(VERSION)}) "
        "ON CONFLICT(code) DO UPDATE SET nom=excluded.nom, phone_prefix=excluded.phone_prefix, "
        "source=excluded.source, licence=excluded.licence, updated_at=excluded.updated_at;",
        "INSERT INTO data_import_runs (id,country_code,provider,dataset,dataset_version,source_url,licence,attribution,started_at,records_read,status) "
        f"VALUES ({sql(run_id)},'BJ','IGN Bénin','Localités et chefs-lieux de village',{sql(VERSION)},"
        f"{sql(SOURCE_URL)},{sql(LICENSE)},{sql(ATTRIBUTION)},{sql(now)},{len(features)},'running') "
        "ON CONFLICT(id) DO UPDATE SET started_at=excluded.started_at, records_read=excluded.records_read, status='running';",
    ]

    statements.append(
        "INSERT INTO regions (id,nom,slug,country_code,source) VALUES "
        "('bj-region-national','Bénin','benin','BJ','IGN Bénin') "
        "ON CONFLICT(id) DO UPDATE SET nom=excluded.nom,country_code=excluded.country_code,source=excluded.source;"
    )
    for department_key, department in departments.items():
        statements.append(
            "INSERT INTO departements (id,region_id,nom,slug,source) VALUES ("
            + ",".join(sql(v) for v in (
                department["id"], "bj-region-national", department["name"], department_key, SOURCE
            ))
            + ") ON CONFLICT(id) DO UPDATE SET region_id=excluded.region_id,nom=excluded.nom,slug=excluded.slug,source=excluded.source;"
        )

    for commune_key, commune in communes.items():
        statements.append(
            "INSERT INTO communes (id,departement_id,nom,slug,source) VALUES ("
            + ",".join(sql(v) for v in (
                commune["id"], commune["department_id"], commune["name"], normalize(commune["name"]), SOURCE
            ))
            + ") ON CONFLICT(id) DO UPDATE SET departement_id=excluded.departement_id,nom=excluded.nom,slug=excluded.slug,source=excluded.source;"
        )

    commune_centers: dict[str, dict] = {}
    for loc in localities:
        current = commune_centers.get(loc["commune_key"])
        if current is None or (loc["population"] or 0) > (current["population"] or 0):
            commune_centers[loc["commune_key"]] = loc
    for commune_key, commune in communes.items():
        center = commune_centers.get(commune_key)
        if center is None:
            raise ValueError(f"Commune sans localité pour créer la ville : {commune['name']}")
        statements.append(
            "INSERT INTO villes_zones (id,commune_id,nom,slug,latitude,longitude,type,nom_normalise,population,source,geonames_id,country_code) VALUES ("
            + ",".join(sql(value) for value in (
                stable_id("bj-ville-", commune_key), commune["id"], commune["name"],
                normalize(commune["name"]), center["lat"], center["lon"], "commune",
                normalize(commune["name"]), None, SOURCE, None, "BJ",
            ))
            + ") ON CONFLICT(id) DO UPDATE SET commune_id=excluded.commune_id,nom=excluded.nom,slug=excluded.slug,"
            "latitude=excluded.latitude,longitude=excluded.longitude,type=excluded.type,nom_normalise=excluded.nom_normalise,"
            "source=excluded.source,country_code=excluded.country_code;"
        )

    statements.append(admin_boundary_sql(
        "bj-adm0", "BJ", "ADM0", "BJ", "Bénin", None,
        combine_polygons([commune["geometry"] for commune in communes.values()]),
        SOURCE, LICENSE, VERSION, now, 0.01,
    ))
    department_geometries: dict[str, list[dict]] = {}
    for commune in communes.values():
        department_geometries.setdefault(commune["adm1_id"], []).append(commune["geometry"])
    for department in departments.values():
        geometries = department_geometries.get(department["adm1_id"])
        if not geometries:
            raise ValueError(f"Département sans commune : {department['name']}")
        statements.append(admin_boundary_sql(
            department["adm1_id"], "BJ", "ADM1", normalize(department["name"]), department["name"],
            "bj-adm0", combine_polygons(geometries), SOURCE, LICENSE, VERSION, now, 0.005,
        ))
    for commune_key, commune in communes.items():
        statements.append(admin_boundary_sql(
            commune["adm2_id"], "BJ", "ADM2", commune_key, commune["name"],
            commune["adm1_id"], commune["geometry"], SOURCE, LICENSE, VERSION, now, 0.002,
        ))
    commune_by_id = {commune["id"]: commune for commune in communes.values()}
    for arr in arrondissements.values():
        commune = commune_by_id.get(arr["commune_id"])
        if commune is None:
            raise ValueError(f"Arrondissement sans commune pour les limites : {arr['nom']}")
        statements.append(admin_boundary_sql(
            stable_id("bj-adm3-", arr["key"]), "BJ", "ADM3", arr["key"], arr["nom"],
            commune["adm2_id"], arr["geometry"], SOURCE, LICENSE, VERSION, now, 0.001,
        ))

    for arr in arrondissements.values():
        statements.append(
            "INSERT INTO arrondissements (id,nom,nom_normalise,commune_id,commune_nom_source,departement_nom_source,code_geographique,source,licence_source,updated_at) VALUES ("
            + ",".join(sql(v) for v in (arr["id"], arr["nom"], arr["normalise"], arr["commune_id"], arr["commune"], arr["departement"], None, SOURCE, LICENSE, now))
            + ") ON CONFLICT(id) DO UPDATE SET nom=excluded.nom, nom_normalise=excluded.nom_normalise, commune_nom_source=excluded.commune_nom_source, departement_nom_source=excluded.departement_nom_source, source=excluded.source, licence_source=excluded.licence_source, updated_at=excluded.updated_at;"
        )

    for loc in localities:
        statements.append(
            "INSERT INTO localites_administratives (id,code_geographique,nom,nom_normalise,type_administratif,statut_administratif,departement_nom_source,commune_nom_source,arrondissement_nom_source,arrondissement_id,latitude,longitude,population,source,source_url,licence_source,dataset_version,importe_le) VALUES ("
            + ",".join(sql(v) for v in (
                loc["id"], loc["code"], loc["name"], loc["normalized"], loc["kind"], loc["status"],
                loc["department"], loc["commune"], loc["arrondissement"], loc["arrondissement_id"],
                loc["lat"], loc["lon"], loc["population"], SOURCE, SOURCE_URL, LICENSE, VERSION, now,
            ))
            + ") ON CONFLICT(code_geographique) DO UPDATE SET nom=excluded.nom, nom_normalise=excluded.nom_normalise, type_administratif=excluded.type_administratif, statut_administratif=excluded.statut_administratif, departement_nom_source=excluded.departement_nom_source, commune_nom_source=excluded.commune_nom_source, arrondissement_nom_source=excluded.arrondissement_nom_source, arrondissement_id=excluded.arrondissement_id, latitude=excluded.latitude, longitude=excluded.longitude, population=excluded.population, source=excluded.source, source_url=excluded.source_url, licence_source=excluded.licence_source, dataset_version=excluded.dataset_version, importe_le=excluded.importe_le;"
        )

    statements.append(
        "UPDATE data_import_runs SET completed_at="
        + sql(now)
        + ", status='validated' WHERE id="
        + sql(run_id)
        + ";"
    )

    args.out.mkdir(parents=True, exist_ok=True)
    for old in args.out.glob("*.sql"):
        old.unlink()
    chunks = []
    for offset in range(0, len(statements), args.chunk):
        chunk = args.out / f"benin-ign-{offset // args.chunk:03d}.sql"
        chunk.write_text("\n".join(statements[offset:offset + args.chunk]) + "\n", encoding="utf-8")
        chunks.append(str(chunk))
    report = {
        "country": "BJ",
        "provider": SOURCE,
        "dataset": "Localités et chefs-lieux de village",
        "dataset_version": VERSION,
        "source_url": SOURCE_URL,
        "commune_boundaries_url": BOUNDARIES_URL,
        "arrondissement_boundaries_url": ARRONDISSEMENTS_URL,
        "communes_boundary_count": len(boundary_records),
        "license": LICENSE,
        "attribution": ATTRIBUTION,
        "features_read": len(features),
        "localities_validated": len(localities),
        "arrondissements_detected": len(arrondissements),
        "region_root_created": "Bénin",
        "departments_detected": len({item["department"] for item in localities}),
        "communes_detected": len({item["commune"] for item in localities}),
        "rejected": len(rejected),
        "localities_assigned_by_polygon": sum(loc["assignment"] == "polygon" for loc in localities),
        "localities_assigned_by_nearest": sum(loc["assignment"] == "nearest" for loc in localities),
        "villes_created": len(communes),
        "admin_boundaries_created": 1 + len(departments) + len(communes) + len(arrondissements),
        "sql_chunks": chunks,
        "note": "Référentiel administratif uniquement : aucun commerce/lieu professionnel créé.",
    }
    (args.out / "quality-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
