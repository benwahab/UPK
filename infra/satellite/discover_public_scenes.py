#!/usr/bin/env python3
"""Discover public Sentinel-2 L2A COG assets from the AWS Open Data catalog.

Raster access is separately verified with anonymous GDAL /vsis3 window reads.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

STAC_SEARCH = "https://earth-search.aws.element84.com/v1/search"
COLLECTION = "sentinel-2-c1-l2a"
STAC_HOST = "earth-search.aws.element84.com"
ASSET_ALIASES = {
    "blue": ("blue", "B02"),
    "green": ("green", "B03"),
    "red": ("red", "B04"),
    "scl": ("scl", "SCL"),
}
PUBLIC_BUCKETS = {
    "sentinel-cogs": "us-west-2",
    "e84-earth-search-sentinel-data": "us-west-2",
    "sentinel-s2-l2a": "eu-central-1",
}


class CatalogError(RuntimeError):
    pass


def load_niger_geometry(path: Path) -> dict[str, Any]:
    document = json.loads(path.read_text(encoding="utf-8"))
    features = document.get("features")
    if not isinstance(features, list) or len(features) != 1:
        raise CatalogError("Le fichier doit contenir exactement une frontière officielle.")
    feature = features[0]
    props = feature.get("properties") or {}
    geometry = feature.get("geometry") or {}
    if props.get("country_code") != "NE" or props.get("level") != "ADM0":
        raise CatalogError("La géométrie fournie n'est pas la frontière ADM0 du Niger.")
    rings = geometry.get("coordinates")
    if geometry.get("type") != "Polygon" or not isinstance(rings, list) or not rings:
        raise CatalogError("La frontière du Niger doit être un Polygon valide.")
    if len(rings[0]) < 4 or rings[0][0] != rings[0][-1]:
        raise CatalogError("Anneau extérieur de frontière invalide ou non fermé.")
    return geometry


def normalize_public_asset(href: str) -> dict[str, str]:
    parsed = urlparse(href)
    if parsed.scheme == "s3":
        bucket, key = parsed.netloc, parsed.path.lstrip("/")
    elif parsed.scheme == "https":
        host = (parsed.hostname or "").lower()
        suffix = ".s3.us-west-2.amazonaws.com"
        suffix2 = ".s3.eu-central-1.amazonaws.com"
        if host.endswith(suffix):
            bucket, key = host[:-len(suffix)], parsed.path.lstrip("/")
        elif host.endswith(suffix2):
            bucket, key = host[:-len(suffix2)], parsed.path.lstrip("/")
        else:
            raise CatalogError("Hôte d'actif HTTPS non autorisé.")
        if parsed.port not in (None, 443) or parsed.username or parsed.password:
            raise CatalogError("URL d'actif HTTPS non sécurisée.")
    else:
        raise CatalogError("Schéma d'actif non pris en charge.")
    if bucket not in PUBLIC_BUCKETS or not key or ".." in key.split("/") or parsed.query or parsed.fragment:
        raise CatalogError("Actif hors des buckets publics Sentinel-2 autorisés.")
    return {"bucket": bucket, "key": key, "region": PUBLIC_BUCKETS[bucket]}


def extract_mgrs_tile(item_id: str) -> str | None:
    """Extract the Sentinel-2 MGRS tile token from a public STAC item ID."""
    match = re.search(r"(T\d{2}[A-Z]{3})", item_id)
    return match.group(1) if match else None


def request_stac(payload: dict[str, Any]) -> dict[str, Any]:
    request = urllib.request.Request(
        STAC_SEARCH, data=json.dumps(payload).encode("utf-8"),
        headers={"Accept": "application/geo+json", "Content-Type": "application/json",
                 "User-Agent": "UPK-Public-Sentinel-Catalog/1.0"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=45) as response:
            if response.status != 200:
                raise CatalogError(f"Earth Search a répondu HTTP {response.status}.")
            return json.loads(response.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as error:
        raise CatalogError(f"Échec du catalogue public Earth Search : {error}") from error


def request_stac_next(link: dict[str, Any]) -> dict[str, Any]:
    """Follow only Earth Search pagination links; never send catalog data to another host."""
    href = link.get("href")
    if not isinstance(href, str):
        raise CatalogError("Lien de pagination STAC invalide.")
    parsed = urlparse(href)
    if (parsed.scheme != "https" or parsed.hostname != STAC_HOST
            or parsed.port not in (None, 443) or parsed.username or parsed.password
            or parsed.path != "/v1/search" or parsed.fragment):
        raise CatalogError("Lien de pagination STAC hors de l'endpoint autorisé.")
    method = str(link.get("method") or "GET").upper()
    if method not in ("GET", "POST"):
        raise CatalogError("Méthode de pagination STAC non prise en charge.")
    body = link.get("body") if method == "POST" else None
    if body is not None and not isinstance(body, dict):
        raise CatalogError("Corps de pagination STAC invalide.")
    headers = {"Accept": "application/geo+json",
               "User-Agent": "UPK-Public-Sentinel-Catalog/1.0"}
    data = None
    if method == "POST":
        headers["Content-Type"] = "application/json"
        data = json.dumps(body or {}).encode("utf-8")
    request = urllib.request.Request(href, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=45) as response:
            if response.status != 200:
                raise CatalogError(f"Earth Search a répondu HTTP {response.status}.")
            return json.loads(response.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as error:
        raise CatalogError(f"Échec de pagination du catalogue public : {error}") from error


def search_scenes(geometry: dict[str, Any], start: dt.datetime, end: dt.datetime,
                  max_cloud: float, limit: int) -> list[dict[str, Any]]:
    payload = {
        "collections": [COLLECTION], "intersects": geometry,
        "datetime": f"{start.isoformat().replace('+00:00', 'Z')}/{end.isoformat().replace('+00:00', 'Z')}",
        "limit": min(limit, 25),  # Smaller pages ensure the requested total can span multiple STAC pages.
    }
    page = request_stac(payload)
    scenes: list[dict[str, Any]] = []
    seen_items: set[str] = set()
    seen_pages: set[str] = set()
    pages_read = 0
    while True:
        pages_read += 1
        if pages_read > max(100, 3 * (limit // 25 + 1)):
            raise CatalogError("Pagination STAC anormalement longue (trop de pages pour la limite demandée).")
        for item in page.get("features", []):
            if not isinstance(item, dict) or item.get("collection") != COLLECTION:
                continue
            item_id = item.get("id")
            if not isinstance(item_id, str) or item_id in seen_items:
                continue
            seen_items.add(item_id)
            props = item.get("properties") or {}
            acquired = props.get("datetime")
            if not isinstance(acquired, str):
                continue
            cloud = props.get("eo:cloud_cover")
            if isinstance(cloud, (int, float)) and cloud > max_cloud:
                continue
            assets = item.get("assets") or {}
            selected: dict[str, Any] = {}
            for name, aliases in ASSET_ALIASES.items():
                asset = next((assets.get(alias) for alias in aliases
                              if isinstance(assets.get(alias), dict)
                              and isinstance(assets[alias].get("href"), str)), None)
                if asset is None:
                    break
                selected[name] = {
                    **normalize_public_asset(asset["href"]),
                    "media_type": asset.get("type"),
                    "title": asset.get("title"),
                }
            if len(selected) != len(ASSET_ALIASES):
                continue
            scenes.append({
                "id": item_id, "mgrs_tile": extract_mgrs_tile(item_id),
                "collection": COLLECTION, "datetime": acquired,
                "cloud_cover_percent": cloud, "platform": props.get("platform"),
                "bbox": item.get("bbox") if isinstance(item.get("bbox"), list) and len(item["bbox"]) == 4 else None,
                "assets": selected,
            })
            if len(scenes) >= limit:
                break
        if len(scenes) >= limit:
            break
        next_link = next((entry for entry in page.get("links", [])
                          if isinstance(entry, dict) and entry.get("rel") == "next"), None)
        if next_link is None:
            break
        page_key = json.dumps({
            "href": next_link.get("href"),
            "method": str(next_link.get("method") or "GET").upper(),
            "body": next_link.get("body"),
        }, sort_keys=True, separators=(",", ":"))
        if not next_link.get("href") or page_key in seen_pages:
            raise CatalogError("Boucle ou lien vide détecté dans la pagination STAC.")
        seen_pages.add(page_key)
        page = request_stac_next(next_link)
    scenes.sort(key=lambda scene: scene["datetime"], reverse=True)
    return scenes


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--boundary", type=Path, default=Path("infra/satellite/niger-boundary.geojson"))
    parser.add_argument("--output", type=Path, default=Path("artifacts/public-sentinel-scenes.json"))
    parser.add_argument("--since-days", type=int, default=60)
    parser.add_argument("--max-cloud-cover", type=float, default=90.0)
    parser.add_argument("--max-items", type=int, default=100)
    args = parser.parse_args()
    if args.since_days < 1 or not 0 <= args.max_cloud_cover <= 100 or args.max_items < 1:
        parser.error("Paramètres de recherche hors limites.")
    try:
        geometry = load_niger_geometry(args.boundary)
        end = dt.datetime.now(dt.timezone.utc)
        scenes = search_scenes(geometry, end - dt.timedelta(days=args.since_days),
                               end, args.max_cloud_cover, args.max_items)
        result = {
            "schema_version": 1, "source": "AWS Open Data / Element 84 Earth Search",
            "collection": COLLECTION, "area": "NE", "boundary_file": str(args.boundary),
            "searched_at": end.isoformat(), "scene_count": len(scenes), "scenes": scenes,
            "notice": "Public catalog discovery only; asset access is verified separately.",
        }
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"{len(scenes)} scène(s) publique(s) Sentinel-2 L2A trouvée(s).")
        return 0
    except (CatalogError, OSError, ValueError) as error:
        print(f"Erreur catalogue public Sentinel-2 : {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
