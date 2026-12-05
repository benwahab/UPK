#!/usr/bin/env python3
"""Prépare l'import des POI OpenStreetMap du Bénin.

Le script télécharge (ou lit) les limites IGN, interroge Overpass, rattache
chaque POI à un arrondissement officiel par point-in-polygon, puis génère des
INSERT D1 idempotents. Aucune écriture distante n'est effectuée.

Usage :
  python3 infra/scripts/import-benin-osm.py --out /tmp/upk-benin-osm
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import re
import unicodedata
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SNAPSHOT = "2026-12-01"
SOURCE = "OpenStreetMap"
LICENCE = "ODbL-1.0"
ATTRIBUTION = "© OpenStreetMap contributors"
COMMUNES_URL = "https://ign.bj/donnees/limites-communales/telecharger/2"
ARRONDISSEMENTS_URL = "https://ign.bj/donnees/limites-des-arrondissements/telecharger/3"
BOUNDS = {"min_lat": 6.0, "max_lat": 13.0, "min_lon": 0.5, "max_lon": 4.2}

CATEGORY_BY_TAG = {
    "amenity": {
        "pharmacy": "pharmacie",
        "hospital": "sante",
        "clinic": "sante",
        "doctors": "sante",
        "dentist": "sante",
        "restaurant": "restaurant",
        "fast_food": "restaurant",
        "cafe": "restaurant",
        "bar": "restaurant",
        "bank": "banque",
        "atm": "distributeur",
        "fuel": "station-service",
        "car_repair": "garage",
        "school": "ecole",
        "university": "ecole",
        "college": "ecole",
        "marketplace": "marche",
        "townhall": "administration",
        "police": "administration",
        "fire_station": "administration",
        "post_office": "administration",
        "courthouse": "administration",
        "prison": "administration",
        "place_of_worship": "lieu-culte",
        "bus_station": "transport",
        "ferry_terminal": "transport",
        "taxi": "transport",
    },
    "tourism": {
        "hotel": "hotel",
        "guest_house": "hotel",
        "hostel": "hotel",
        "motel": "hotel",
    },
    "leisure": {
        "sports_centre": "loisirs",
        "stadium": "loisirs",
        "park": "loisirs",
        "playground": "loisirs",
    },
}

OVERPASS_QUERY = """
[out:json][timeout:180];
area["ISO3166-1"="BJ"][admin_level=2]->.a;
(
  nwr["amenity"~"^(pharmacy|hospital|clinic|doctors|dentist|restaurant|fast_food|cafe|bar|bank|atm|fuel|car_repair|school|university|college|marketplace|townhall|police|fire_station|post_office|courthouse|prison|place_of_worship|bus_station|ferry_terminal|taxi)$"](area.a);
  nwr["shop"](area.a);
  nwr["tourism"~"^(hotel|guest_house|hostel|motel)$"](area.a);
  nwr["healthcare"](area.a);
  nwr["office"](area.a);
  nwr["leisure"~"^(sports_centre|stadium|park|playground)$"](area.a);
);
out center tags;
"""


def load_module(path: Path, name: str):
    spec = importlib.util.spec_from_file_location(name, path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Module introuvable : {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


BENIN = load_module(ROOT / "infra/scripts/import-benin-ign.py", "upk_benin_ign")
SAHEL = load_module(ROOT / "infra/scripts/import-sahel.py", "upk_import_sahel")
SAHEL.SNAPSHOT = SNAPSHOT


def load_geojson(path: Path | None, url: str) -> dict:
    if path is not None:
        payload = path.read_bytes()
    else:
        request = urllib.request.Request(
            url,
            headers={"User-Agent": "UPK-data-import/1.0 (open-data attribution: IGN Benin)"},
        )
        with urllib.request.urlopen(request, timeout=120) as response:
            payload = response.read()
    data = json.loads(payload.decode("utf-8-sig"))
    if data.get("type") != "FeatureCollection" or not isinstance(data.get("features"), list):
        raise ValueError("GeoJSON invalide : FeatureCollection attendue.")
    return data


def load_osm(path: Path | None) -> dict:
    if path is not None:
        return json.loads(path.read_text(encoding="utf-8"))
    payload = urllib.parse.urlencode({"data": OVERPASS_QUERY}).encode("utf-8")
    errors: list[str] = []
    for endpoint in (
        "https://overpass-api.de/api/interpreter",
        "https://overpass.kumi.systems/api/interpreter",
        "https://overpass.private.coffee/api/interpreter",
    ):
        request = urllib.request.Request(
            endpoint,
            data=payload,
            headers={"User-Agent": "UPK-data-import/1.0 (ODbL attribution: OpenStreetMap)"},
        )
        try:
            with urllib.request.urlopen(request, timeout=300) as response:
                return json.loads(response.read().decode("utf-8"))
        except Exception as error:  # noqa: BLE001 - on essaie le miroir suivant
            errors.append(f"{endpoint}: {error}")
    raise RuntimeError("Overpass indisponible : " + " | ".join(errors))


ALIAS_KEYS = (
    "name:fr",
    "name:en",
    "name:ar",
    "alt_name",
    "official_name",
    "old_name",
    "short_name",
    "loc_name",
    "int_name",
)



def normalize_search(value: str) -> str:
    """Même clé de recherche que `normalizeSearch` côté TypeScript."""
    if re.search(r"[\u0600-\u06ff]", value):
        value = re.sub(r"[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed]", "", value)
        value = re.sub(r"[\u0623\u0625\u0622\u0671]", "\u0627", value)
        value = value.replace("\u0649", "\u064a").replace("\u0629", "\u0647")
        value = value.replace("\u0640", "")
        return re.sub(r"\s+", " ", value).strip()
    value = unicodedata.normalize("NFD", value)
    value = "".join(ch for ch in value if not unicodedata.combining(ch))
    value = value.lower().replace("\u2019", " ").replace("'", " ")
    value = re.sub(r"[^a-z0-9\u0600-\u06ff]+", " ", value)
    return re.sub(r"\s+", " ", value).strip()


GENERIC_ALIAS_TERMS = {
    normalize_search(term)
    for term in (
        "mosquée", "église", "école", "école primaire", "école coranique",
        "maternelle", "lycée", "collège", "université", "marché", "souk",
        "pharmacie", "hôpital", "clinique", "dispensaire", "centre de santé",
        "poste de santé", "cabinet médical", "restaurant", "hôtel", "auberge",
        "café", "bar", "banque", "station", "station service", "station essence",
        "gare", "gare routière", "aéroport", "commissariat", "gendarmerie",
        "police", "mairie", "préfecture", "tribunal", "poste", "douane",
        "cimetière", "stade", "parking", "garage", "boutique", "magasin",
        "mosque", "church", "school", "primary school", "preschool",
        "high school", "university", "market", "pharmacy", "hospital", "clinic",
        "health center", "restaurant", "hotel", "bank", "gas station",
        "fuel station", "bus station", "airport", "police", "police station",
        "customs", "cemetery", "stadium", "parking", "garage", "shop", "store",
        "مسجد", "كنيسة", "مدرسة", "سوق", "صيدلية", "مستشفى", "عيادة",
        "مركز صحي", "مطعم", "فندق", "بنك", "محطة", "محطة وقود",
        "محطة حافلات", "مطار", "شرطة", "درك", "بلدية", "محكمة", "جمارك",
        "مقبرة", "ملعب", "موقف سيارات", "ورشة", "متجر",
    )
}


BRAND_ALIAS_TERMS = {
    normalize_search(term)
    for term in (
        "boa", "bank of africa", "بنك أفريقيا", "uba", "united bank for africa",
        "oilibya", "أويليبيا", "world vision", "orange", "أورنج", "moov",
        "mtn", "airtel", "ecobank", "إيكوبنك", "orabank", "coris bank",
        "bsic", "société générale", "societe generale", "total",
        "totalenergies", "shell", "station total", "station shell", "canal+",
        "canal plus",
    )
}


def aliases_for(tags: dict[str, str], name: str) -> list[dict[str, str]]:
    seen = {normalize_search(name)}
    aliases: list[dict[str, str]] = []
    for key in ALIAS_KEYS:
        raw = tags.get(key)
        if not raw:
            continue
        langue = key.split(":", 1)[1] if key.startswith("name:") else "fr"
        if langue not in {"fr", "en", "ar"}:
            continue
        for part in re.split(r"[;|]", raw):
            alias = part.strip()
            normalized = normalize_search(alias)
            if len(normalized) < 3 or normalized in seen or normalized in GENERIC_ALIAS_TERMS:
                continue
            seen.add(normalized)
            aliases.append(
                {
                    "alias": alias,
                    "alias_normalise": normalized,
                    "langue": langue,
                    "type": "brand" if normalized in BRAND_ALIAS_TERMS else "alias",
                }
            )
    return aliases


def alias_sql(place_id: str, alias: dict[str, str]) -> str:
    key = f"{place_id}|{alias['alias_normalise']}|{alias['langue']}"
    return (
        "INSERT INTO place_aliases (id, place_id, alias, alias_normalise, langue, source, type) "
        f"VALUES ({BENIN.sql(BENIN.stable_id('alias-', key))}, {BENIN.sql(place_id)}, "
        f"{BENIN.sql(alias['alias'])}, {BENIN.sql(alias['alias_normalise'])}, "
        f"{BENIN.sql(alias['langue'])}, 'openstreetmap', {BENIN.sql(alias.get('type', 'alias'))}) "
        "ON CONFLICT(place_id, alias_normalise, langue) DO UPDATE SET "
        "alias=excluded.alias, source=excluded.source, type=excluded.type;"
    )


def category_for(tags: dict[str, str]) -> str | None:
    for key, mapping in CATEGORY_BY_TAG.items():
        value = tags.get(key)
        if value and value in mapping:
            return mapping[value]
    if tags.get("shop"):
        return "commerce"
    if tags.get("healthcare"):
        return "sante"
    if tags.get("office"):
        return "services-professionnels"
    return None


def normalized_phone(value: str | None) -> str | None:
    if not value:
        return None
    digits = re.sub(r"\D", "", value)
    if not digits:
        return None
    if digits.startswith("00"):
        digits = digits[2:]
    if digits.startswith("229") and len(digits) == 11:
        return "+" + digits
    if digits.startswith("0") and len(digits) == 9:
        return "+229" + digits[1:]
    if len(digits) == 8:
        return "+229" + digits
    if 8 <= len(digits) <= 15:
        return "+" + digits
    return None


def website(value: str | None) -> str | None:
    if not value:
        return None
    value = value.strip()
    if not value:
        return None
    return value if value.startswith(("http://", "https://")) else "https://" + value


def address(tags: dict[str, str]) -> str | None:
    street = tags.get("addr:street")
    number = tags.get("addr:housenumber")
    if street and number:
        return f"{number} {street}"
    return street or tags.get("addr:full")


def build_admin(communes: dict, arrondissements: dict) -> list[dict]:
    records: list[dict] = []
    for feature in arrondissements["features"]:
        props = feature.get("properties") or {}
        department = str(props.get("DEPARTEMEN") or "").strip()
        commune = str(props.get("COMMUNE") or "").strip()
        name = str(props.get("ARRONDISSE") or "").strip()
        geometry = feature.get("geometry") or {}
        if not all((department, commune, name)) or geometry.get("type") not in ("Polygon", "MultiPolygon"):
            raise ValueError("Arrondissement IGN invalide.")
        min_lat, min_lon, max_lat, max_lon = BENIN.geometry_bbox(geometry)
        key = "|".join((BENIN.normalize(department), BENIN.normalize(commune), BENIN.normalize(name)))
        records.append({
            "key": key,
            "department": department,
            "commune": commune,
            "name": name,
            "geometry": geometry,
            "area": (max_lat - min_lat) * (max_lon - min_lon),
        })
    if len(records) != 546:
        raise ValueError(f"546 arrondissements attendus, {len(records)} trouvés.")
    if len(communes["features"]) != 77:
        raise ValueError(f"77 communes attendues, {len(communes['features'])} trouvées.")
    return records


def place_record(element: dict, admin: list[dict], now: str) -> dict | None:
    tags = element.get("tags") or {}
    name = (
        tags.get("name:fr")
        or tags.get("name")
        or tags.get("name:en")
        or tags.get("official_name")
        or ""
    ).strip()
    if not name:
        return None
    category = category_for(tags)
    if category is None:
        return None
    if element.get("type") == "node":
        lat, lon = element.get("lat"), element.get("lon")
    else:
        center = element.get("center") or {}
        lat, lon = center.get("lat"), center.get("lon")
    try:
        lat, lon = float(lat), float(lon)
    except (TypeError, ValueError):
        return None
    if not (
        BOUNDS["min_lat"] <= lat <= BOUNDS["max_lat"]
        and BOUNDS["min_lon"] <= lon <= BOUNDS["max_lon"]
    ):
        return None
    arrondissement = BENIN.find_containing(lon, lat, admin)
    if arrondissement is None:
        arrondissement, distance = BENIN.nearest_candidate(lon, lat, admin)
        if distance > 0.05:
            return None
    department_key = BENIN.normalize(arrondissement["department"])
    commune_key = department_key + "|" + BENIN.normalize(arrondissement["commune"])
    osm_type = str(element.get("type"))
    osm_id = str(element.get("id"))
    phone = normalized_phone(
        tags.get("phone") or tags.get("contact:phone") or tags.get("mobile")
    )
    website_url = website(tags.get("website") or tags.get("contact:website"))
    quartier = tags.get("addr:suburb") or tags.get("addr:quarter") or tags.get("addr:neighbourhood")
    return {
        "id": f"osm_{osm_type}_{osm_id}",
        "nom": name,
        "nom_normalise": BENIN.normalize(name),
        "description": tags.get("description"),
        "categorie_slug": category,
        "region_id": "bj-region-national",
        "departement_id": BENIN.stable_id("bj-dep-", department_key),
        "commune_id": BENIN.stable_id("bj-com-", commune_key),
        "ville_zone_id": BENIN.stable_id("bj-ville-", commune_key),
        "quartier": quartier,
        "quartier_normalise": BENIN.normalize(quartier) if quartier else None,
        "adresse": address(tags),
        "latitude": lat,
        "longitude": lon,
        "telephone": phone,
        "telephone_normalise": phone,
        "whatsapp": normalized_phone(tags.get("contact:whatsapp")),
        "horaires": tags.get("opening_hours"),
        "site_web": website_url,
        "statut_publication": "valide",
        "statut_verification": "source_fiable",
        "owner_id": None,
        "source": "openstreetmap",
        "osm_id": osm_id,
        "osm_type": osm_type,
        "licence_source": LICENCE,
        "importe_le": now,
        "metadata": None,
        "contact_email": None,
        "gps_precision_m": 15 if osm_type == "node" else 40 if osm_type == "way" else 100,
        "motif_refus": None,
        "modere_par": None,
        "modere_le": None,
        "langue": "fr",
        "pays": "BJ",
        "source_url": f"https://www.openstreetmap.org/{osm_type}/{osm_id}",
        "osm_tags": json.dumps(tags, ensure_ascii=False, separators=(",", ":")),
        "aliases": aliases_for(tags, name),
        "actif": 1,
        "created_at": now,
        "updated_at": now,
        "arrondissement_id": BENIN.stable_id("bj-arr-", arrondissement["key"]),
    }


def category_statements() -> list[str]:
    data = json.loads((ROOT / "seed/categories-2026-11-27.json").read_text(encoding="utf-8"))
    statements: list[str] = []
    for category in data["categories"]:
        statements.append(
            "INSERT INTO categories (id, nom, slug, icone, ordre, created_at) VALUES ("
            f"{BENIN.sql('cat_' + category['slug'])}, {BENIN.sql(category['nom'])}, {BENIN.sql(category['slug'])}, "
            f"{BENIN.sql(category.get('icone'))}, {category['ordre']}, {BENIN.sql(SNAPSHOT + 'T00:00:00.000Z')}) "
            "ON CONFLICT(slug) DO UPDATE SET nom=excluded.nom, icone=excluded.icone, ordre=excluded.ordre;"
        )
        for language, name in category["translations"].items():
            statements.append(
                "INSERT INTO category_translations (category_id, langue, nom) "
                f"SELECT id, {BENIN.sql(language)}, {BENIN.sql(name)} FROM categories WHERE slug={BENIN.sql(category['slug'])} "
                "ON CONFLICT(category_id, langue) DO UPDATE SET nom=excluded.nom;"
            )
    return statements


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--osm", type=Path)
    parser.add_argument("--communes", type=Path)
    parser.add_argument("--arrondissements", type=Path)
    parser.add_argument("--out", type=Path, default=Path("/tmp/upk-benin-osm"))
    parser.add_argument("--chunk", type=int, default=400)
    args = parser.parse_args()
    if args.chunk < 1:
        parser.error("--chunk doit être supérieur à zéro")

    communes = load_geojson(args.communes, COMMUNES_URL)
    arrondissements = load_geojson(args.arrondissements, ARRONDISSEMENTS_URL)
    admin = build_admin(communes, arrondissements)
    osm = load_osm(args.osm)
    elements = osm.get("elements") or []
    if not isinstance(elements, list):
        raise ValueError("Réponse Overpass invalide.")

    now = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    places: list[dict] = []
    seen: set[str] = set()
    rejected: list[dict] = []
    for element in elements:
        record = place_record(element, admin, now)
        if record is None:
            rejected.append({"type": element.get("type"), "id": element.get("id")})
            continue
        if record["id"] in seen:
            rejected.append({"type": element.get("type"), "id": element.get("id"), "reason": "doublon"})
            continue
        seen.add(record["id"])
        places.append(record)

    run_id = f"osm-bj-{SNAPSHOT}"
    statements: list[str] = [
        "PRAGMA foreign_keys = ON;",
        "INSERT INTO data_import_runs (id,country_code,provider,dataset,dataset_version,source_url,licence,attribution,started_at,records_read,status) "
        f"VALUES ({BENIN.sql(run_id)},'BJ',{BENIN.sql(SOURCE)},{BENIN.sql('osm-bj')},{BENIN.sql(SNAPSHOT)},"
        f"{BENIN.sql('https://planet.openstreetmap.org/')},{BENIN.sql(LICENCE)},{BENIN.sql(ATTRIBUTION)},"
        f"{BENIN.sql(now)},{len(elements)},'running') "
        "ON CONFLICT(id) DO UPDATE SET started_at=excluded.started_at, records_read=excluded.records_read, status='running';",
    ] + category_statements()
    for place in places:
        statements.append(SAHEL.place_sql(place))
        for alias in place.get("aliases", []):
            statements.append(alias_sql(place["id"], alias))
        provenance = SAHEL.place_source_sql(place)
        if provenance:
            statements.append(provenance)

    statements.append(
        "UPDATE data_import_runs SET completed_at="
        f"{BENIN.sql(now)}, records_inserted={len(places)}, records_rejected={len(rejected)}, status='validated' "
        f"WHERE id={BENIN.sql(run_id)};"
    )

    args.out.mkdir(parents=True, exist_ok=True)
    for old in args.out.glob("*.sql"):
        old.unlink()
    chunks: list[str] = []
    for offset in range(0, len(statements), args.chunk):
        chunk = args.out / f"benin-osm-{offset // args.chunk:03d}.sql"
        chunk.write_text("\n".join(statements[offset:offset + args.chunk]) + "\n", encoding="utf-8")
        chunks.append(str(chunk))

    report = {
        "country": "BJ",
        "provider": SOURCE,
        "licence": LICENCE,
        "attribution": ATTRIBUTION,
        "snapshot": SNAPSHOT,
        "elements_read": len(elements),
        "places_validated": len(places),
        "rejected": len(rejected),
        "categories": {
            category: sum(place["categorie_slug"] == category for place in places)
            for category in sorted({place["categorie_slug"] for place in places})
        },
        "sql_chunks": chunks,
    }
    (args.out / "quality-report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
