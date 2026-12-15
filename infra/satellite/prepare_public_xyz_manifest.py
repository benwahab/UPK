#!/usr/bin/env python3
"""Prepare a minimal remote /vsis3 manifest from a verified public Sentinel scene."""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

try:
    from .discover_public_scenes import CatalogError, normalize_public_asset
except ImportError:  # direct script execution
    from discover_public_scenes import CatalogError, normalize_public_asset


class ManifestError(RuntimeError):
    pass


def prepare_manifest(
    discovery_path: Path, inspection_path: Path, output_path: Path
) -> dict[str, Any]:
    discovery = json.loads(discovery_path.read_text(encoding="utf-8"))
    inspection = json.loads(inspection_path.read_text(encoding="utf-8"))
    if inspection.get("result") != "anonymous_cog_in_country_window_reads_verified":
        raise ManifestError("Le rapport d'inspection ne valide pas les COG à l'intérieur du Niger.")
    scene_id = inspection.get("scene_id")
    matches = [scene for scene in discovery.get("scenes", []) if scene.get("id") == scene_id]
    if len(matches) != 1:
        raise ManifestError("La scène vérifiée est absente ou ambiguë dans le catalogue.")
    source_scene = matches[0]
    assets = source_scene.get("assets") or {}
    prepared_assets = {}
    for band in ("red", "green", "blue", "scl"):
        asset = assets.get(band)
        if not isinstance(asset, dict):
            raise ManifestError(f"Actif {band} absent de la scène vérifiée.")
        bucket, key, region = asset.get("bucket"), asset.get("key"), asset.get("region")
        if not all(isinstance(value, str) and value for value in (bucket, key, region)):
            raise ManifestError(f"Métadonnées de l'actif {band} incomplètes.")
        normalized = normalize_public_asset(f"s3://{bucket}/{key}")
        if normalized["region"] != region:
            raise ManifestError(f"Région incohérente pour l'actif {band}.")
        prepared_assets[band] = f"/vsis3/{bucket}/{key}"

    scene = {
        "id": scene_id,
        "datetime": source_scene["datetime"],
        "assets": prepared_assets,
    }
    result = {
        "schema_version": 1,
        "source": "AWS Open Data / Element 84 Earth Search — public Sentinel-2 C1 L2A COG",
        "area": "NE",
        "boundary": "official Niger ADM0 polygon",
        "access": "anonymous read-only GDAL /vsis3",
        "scenes": [scene],
    }
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return result


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--discovery", type=Path, required=True)
    parser.add_argument("--inspection", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        result = prepare_manifest(args.discovery, args.inspection, args.output)
        print(f"Manifeste distant préparé pour la scène vérifiée {result['scenes'][0]['id']}.")
        return 0
    except (ManifestError, CatalogError, OSError, ValueError, KeyError) as error:
        print(f"Erreur préparation manifeste satellite public : {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
