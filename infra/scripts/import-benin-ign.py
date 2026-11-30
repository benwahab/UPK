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
    boundaries = {}
    for boundary in boundary_features:
        props = boundary.get("properties") or {}
        name = normalize(str(props.get("NAME1_") or ""))
        geometry = boundary.get("geometry") or {}
        if not name or geometry.get("type") not in ("Polygon", "MultiPolygon"):
            raise ValueError("Limite communale IGN invalide ou sans nom.")
        if name in boundaries:
            raise ValueError(f"Nom de commune dupliqué dans les limites IGN : {name}")
        boundaries[name] = geometry

    arrondissement_data = load_geojson(args.arrondissement_boundaries, ARRONDISSEMENTS_URL)
    arrondissement_features = arrondissement_data["features"]
    if len(arrondissement_features) != 546:
        raise ValueError(f"Le référentiel IGN contient {len(arrondissement_features)} arrondissements, 546 attendus.")
    arrondissements: dict[str, dict] = {}
    arrondissement_polygons = {}
    for feature in arrondissement_features:
        props = feature.get("properties") or {}
        department = str(props.get("DEPARTEMEN") or "").strip()
        commune = str(props.get("COMMUNE") or "").strip()
        name = str(props.get("ARRONDISSE") or "").strip()
        geometry = feature.get("geometry") or {}
        key = "|".join((normalize(department), normalize(commune), normalize(name)))
        if not all((department, commune, name)) or geometry.get("type") not in ("Polygon", "MultiPolygon"):
            raise ValueError("Limite d’arrondissement IGN invalide ou incomplète.")
        if key in arrondissement_polygons:
            raise ValueError(f"Arrondissement IGN dupliqué : {key}")
        arrondissement_id = stable_id("bj-arr-", key)
        arrondissement_polygons[key] = geometry
        arrondissements[arrondissement_id] = {
            "id": arrondissement_id,
            "nom": name,
            "normalise": normalize(name),
            "commune": commune,
            "departement": department,
            "commune_id": None,
        }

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
            department = str(props.get("Départeme") or "").strip()
            commune = str(props.get("Commune") or "").strip()
            arrondissement = str(props.get("Arrondisst") or "").strip()
            code = str(props.get("Code_GEO") or "").strip()
            kind = str(props.get("Type") or "LOCALITE").strip().upper()
            status = str(props.get("Statut_ADM") or "").strip() or None
            population = props.get("Population")
            population = int(population) if population not in (None, "") else None
            if not name or not department or not commune or not code:
                raise ValueError("nom, département, commune ou Code_GEO manquant")
            if code in seen_codes:
                raise ValueError("Code_GEO dupliqué")
            if not (BOUNDS["min_lon"] <= lon <= BOUNDS["max_lon"] and BOUNDS["min_lat"] <= lat <= BOUNDS["max_lat"]):
                raise ValueError("coordonnées hors emprise béninoise attendue")
            commune_boundary = boundaries.get(normalize(commune))
            if commune_boundary is None or not point_in_geometry(lon, lat, commune_boundary):
                raise ValueError("localité hors du polygone de sa commune officielle IGN")
            arrondissement_key = "|".join((normalize(department), normalize(commune), normalize(arrondissement)))
            arrondissement_boundary = arrondissement_polygons.get(arrondissement_key)
            if arrondissement_boundary is None or not point_in_geometry(lon, lat, arrondissement_boundary):
                raise ValueError("localité hors du polygone de son arrondissement officiel IGN")
            if not (-180 <= lon <= 180 and -90 <= lat <= 90):
                raise ValueError("coordonnées hors WGS84")
            seen_codes.add(code)
        except (TypeError, ValueError, IndexError) as error:
            rejected.append({"feature_index": index, "reason": str(error)})
            continue

        arr_key = "|".join((normalize(department), normalize(commune), normalize(arrondissement)))
        arr_id = stable_id("bj-arr-", arr_key) if arrondissement else None
        localities.append({
            "id": stable_id("bj-loc-", code),
            "code": code,
            "name": name,
            "normalized": normalize(name),
            "kind": kind,
            "status": status,
            "department": department,
            "commune": commune,
            "arrondissement": arrondissement or None,
            "arrondissement_id": arr_id,
            "lat": lat,
            "lon": lon,
            "population": population,
        })

    departments: dict[str, dict] = {}
    communes: dict[str, dict] = {}
    for loc in localities:
        department_key = normalize(loc["department"])
        department_id = stable_id("bj-dep-", department_key)
        departments[department_key] = {"id": department_id, "name": loc["department"]}
        commune_key = department_key + "|" + normalize(loc["commune"])
        existing = communes.get(commune_key)
        if existing and existing["department_id"] != department_id:
            raise ValueError(f"Commune rattachée à plusieurs départements : {loc['commune']}")
        communes[commune_key] = {
            "id": stable_id("bj-com-", commune_key),
            "name": loc["commune"],
            "department_id": department_id,
        }

    for arr in arrondissements.values():
        commune_key = normalize(arr["departement"]) + "|" + normalize(arr["commune"])
        if commune_key not in communes:
            raise ValueError(f"Arrondissement sans commune dans le référentiel des localités : {arr['nom']}")
        arr["commune_id"] = communes[commune_key]["id"]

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
        "communes_boundary_count": len(boundaries),
        "license": LICENSE,
        "attribution": ATTRIBUTION,
        "features_read": len(features),
        "localities_validated": len(localities),
        "arrondissements_detected": len(arrondissements),
        "region_root_created": "Bénin",
        "departments_detected": len({item["department"] for item in localities}),
        "communes_detected": len({item["commune"] for item in localities}),
        "rejected": len(rejected),
        "sql_chunks": chunks,
        "note": "Référentiel administratif uniquement : aucun commerce/lieu professionnel créé.",
    }
    (args.out / "quality-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
