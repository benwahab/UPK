#!/usr/bin/env python3
"""Discover Sentinel-2 L2A scenes intersecting the exact Niger ADM0 polygon.

This stage only queries STAC metadata. It never downloads imagery or publishes
tiles; raster processing and R2 publication are separate, quality-gated stages.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

STAC_SEARCH = "https://stac.dataspace.copernicus.eu/v1/search"
COLLECTION = "sentinel-2-l2a"
COPERNICUS_HOST = "dataspace.copernicus.eu"
REQUIRED_ASSET_GROUPS = {
    "blue": ("B02_10m", "B02", "blue", "b02"),
    "green": ("B03_10m", "B03", "green", "b03"),
    "red": ("B04_10m", "B04", "red", "b04"),
    "scl": ("SCL_20m", "SCL", "scl_20m", "scl"),
}


class CatalogError(RuntimeError):
    pass


def _validate_copernicus_url(url: str, *, stac_only: bool = False) -> str:
    """Validate an HTTPS Copernicus URL, including redirects and pagination links."""
    try:
        parsed = urlparse(url)
        host = (parsed.hostname or "").lower().rstrip(".")
        port = parsed.port
    except ValueError as error:
        raise CatalogError("URL Copernicus invalide.") from error
    valid_host = host == COPERNICUS_HOST or host.endswith("." + COPERNICUS_HOST)
    if (
        parsed.scheme != "https" or not valid_host
        or parsed.username is not None or parsed.password is not None
        or port not in (None, 443) or not parsed.path.startswith("/")
        or (stac_only and host != "stac.dataspace.copernicus.eu")
    ):
        raise CatalogError("URL Copernicus externe ou non sécurisée refusée.")
    return url


def _validate_asset_href(href: str) -> str:
    """Accept only documented Copernicus S3 objects or HTTPS assets on its domain."""
    try:
        parsed = urlparse(href)
        if parsed.scheme == "s3":
            if (
                parsed.netloc != "eodata" or parsed.username is not None
                or parsed.password is not None or not parsed.path.startswith("/Sentinel-2/")
                or parsed.query or parsed.fragment
            ):
                raise CatalogError("Chemin d’actif S3 Copernicus non autorisé.")
            return href
    except ValueError as error:
        raise CatalogError("URL d’actif Copernicus invalide.") from error
    return _validate_copernicus_url(href)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """Do not follow redirects: every destination must be explicitly revalidated."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise CatalogError("Redirection HTTP refusée pendant la découverte STAC.")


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
    if geometry.get("type") != "Polygon":
        raise CatalogError("La frontière du Niger doit être un Polygon.")
    rings = geometry.get("coordinates")
    if not isinstance(rings, list) or not rings or len(rings[0]) < 4:
        raise CatalogError("Anneau extérieur de frontière invalide.")
    if rings[0][0] != rings[0][-1]:
        raise CatalogError("L'anneau extérieur de frontière n'est pas fermé.")
    return geometry


def _request_json(
    url: str, payload: dict[str, Any] | None = None, method: str | None = None
) -> dict[str, Any]:
    _validate_copernicus_url(url, stac_only=True)
    data = None if payload is None else json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(
        url, data=data,
        headers={
            "Accept": "application/geo+json, application/json",
            "User-Agent": "UPK-Satellite-Catalog/1.0",
            **({"Content-Type": "application/json"} if data is not None else {}),
        },
        method=method or ("GET" if data is None else "POST"),
    )
    opener = urllib.request.build_opener(_NoRedirect)
    try:
        with opener.open(request, timeout=45) as response:
            if response.status != 200:
                raise CatalogError(f"STAC a répondu HTTP {response.status}.")
            return json.loads(response.read().decode("utf-8"))
    except CatalogError:
        raise
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as error:
        raise CatalogError(f"Échec de la requête STAC : {error}") from error


def _asset_entry(
    assets: dict[str, Any], aliases: tuple[str, ...]
) -> tuple[str, dict[str, Any]] | None:
    for alias in aliases:
        asset = assets.get(alias)
        if isinstance(asset, dict) and isinstance(asset.get("href"), str):
            return alias, asset
    return None


def _safe_asset_metadata(asset: dict[str, Any]) -> dict[str, Any]:
    """Keep STAC format/grid hints needed to choose a safe windowed reader."""
    metadata: dict[str, Any] = {}
    for key in (
        "type", "roles", "title", "eo:bands", "file:size",
        "file:checksum", "proj:epsg", "proj:shape", "proj:transform",
        "raster:bands",
    ):
        if key in asset:
            metadata[key] = asset[key]
    return metadata


def normalize_item(item: dict[str, Any]) -> dict[str, Any] | None:
    if item.get("collection") != COLLECTION:
        return None
    assets = item.get("assets")
    if not isinstance(assets, dict):
        return None
    entries = {
        name: _asset_entry(assets, aliases)
        for name, aliases in REQUIRED_ASSET_GROUPS.items()
    }
    if any(value is None for value in entries.values()):
        return None
    selected = {
        name: entry[1]["href"]
        for name, entry in entries.items()
        if entry is not None
    }
    for href in selected.values():
        _validate_asset_href(href)
    asset_metadata = {
        name: {"stac_asset_key": entry[0], **_safe_asset_metadata(entry[1])}
        for name, entry in entries.items()
        if entry is not None
    }

    properties = item.get("properties") or {}
    acquired = properties.get("datetime") or properties.get("start_datetime")
    if not isinstance(acquired, str):
        return None
    cloud = properties.get("eo:cloud_cover")
    if cloud is not None and not isinstance(cloud, (int, float)):
        cloud = None
    self_link = next(
        (link.get("href") for link in item.get("links", [])
         if link.get("rel") == "self" and isinstance(link.get("href"), str)),
        None,
    )
    if self_link is not None:
        _validate_copernicus_url(self_link, stac_only=True)
    return {
        "id": item.get("id"), "collection": COLLECTION, "datetime": acquired,
        "cloud_cover_percent": cloud, "platform": properties.get("platform"),
        "assets": selected, "asset_metadata": asset_metadata,
        "item_url": self_link,
    }


def search_scenes(
    geometry: dict[str, Any], start: dt.datetime, end: dt.datetime,
    max_cloud_cover: float, max_items: int,
) -> list[dict[str, Any]]:
    payload: dict[str, Any] = {
        "collections": [COLLECTION], "intersects": geometry,
        "datetime": f"{start.isoformat().replace('+00:00', 'Z')}/{end.isoformat().replace('+00:00', 'Z')}",
        "limit": min(max_items, 100),
    }
    scenes: list[dict[str, Any]] = []
    next_url: str | None = STAC_SEARCH
    next_payload: dict[str, Any] | None = payload
    next_method = "POST"
    while next_url and len(scenes) < max_items:
        _validate_copernicus_url(next_url, stac_only=True)
        page = _request_json(next_url, next_payload, next_method)
        features = page.get("features", [])
        if not isinstance(features, list):
            raise CatalogError("Réponse STAC invalide : 'features' absent.")
        for feature in features:
            if not isinstance(feature, dict):
                continue
            scene = normalize_item(feature)
            if not scene:
                continue
            cloud = scene["cloud_cover_percent"]
            if cloud is not None and cloud > max_cloud_cover:
                continue
            scenes.append(scene)
            if len(scenes) >= max_items:
                break
        next_link = next(
            (link for link in page.get("links", [])
             if link.get("rel") == "next" and isinstance(link.get("href"), str)),
            None,
        )
        if next_link:
            next_url = _validate_copernicus_url(next_link["href"], stac_only=True)
            next_method = str(next_link.get("method", "GET")).upper()
            if next_method not in ("GET", "POST"):
                raise CatalogError("Méthode de pagination STAC non prise en charge.")
            next_payload = next_link.get("body") if next_method == "POST" else None
        else:
            next_url = None
            next_payload = None
    scenes.sort(key=lambda scene: scene["datetime"], reverse=True)
    return scenes


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--boundary", type=Path, default=Path("infra/satellite/niger-boundary.geojson"))
    parser.add_argument("--output", type=Path, default=Path("satellite-scenes.json"))
    parser.add_argument("--since-days", type=int, default=60)
    parser.add_argument("--max-cloud-cover", type=float, default=90.0)
    parser.add_argument("--max-items", type=int, default=500)
    args = parser.parse_args()
    if args.since_days < 1 or not 0 <= args.max_cloud_cover <= 100 or args.max_items < 1:
        parser.error("Paramètres de recherche hors limites.")
    try:
        geometry = load_niger_geometry(args.boundary)
        end = dt.datetime.now(dt.timezone.utc)
        start = end - dt.timedelta(days=args.since_days)
        scenes = search_scenes(geometry, start, end, args.max_cloud_cover, args.max_items)
        result = {
            "schema_version": 1, "source": "Copernicus Data Space Ecosystem STAC",
            "collection": COLLECTION, "area": "NE", "boundary_file": str(args.boundary),
            "searched_at": end.isoformat(),
            "search_window": {"start": start.isoformat(), "end": end.isoformat()},
            "max_scene_cloud_cover_percent": args.max_cloud_cover,
            "scene_count": len(scenes), "scenes": scenes,
            "notice": "Catalog discovery only; no imagery has been downloaded or published.",
        }
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"{len(scenes)} scène(s) Sentinel-2 L2A trouvée(s). Résultat : {args.output}")
        return 0
    except (CatalogError, OSError, ValueError) as error:
        print(f"Erreur catalogue satellite : {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
