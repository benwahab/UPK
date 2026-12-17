#!/usr/bin/env python3
"""Select recent public Sentinel-2 scenes per MGRS tile for a Niger mosaic."""
from __future__ import annotations

import argparse
import json
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any

try:
    from .discover_public_scenes import CatalogError, extract_mgrs_tile, normalize_public_asset
except ImportError:  # direct script execution
    from discover_public_scenes import CatalogError, extract_mgrs_tile, normalize_public_asset


class MosaicManifestError(RuntimeError):
    pass


def prepare_mosaic_manifest(
    discovery_path: Path, output_path: Path,
    max_per_tile: int = 3, max_total_scenes: int = 60,
) -> dict[str, Any]:
    if max_per_tile < 1 or max_total_scenes < 1:
        raise MosaicManifestError("Les limites de scènes doivent être positives.")
    discovery = json.loads(discovery_path.read_text(encoding="utf-8"))
    groups: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for scene in discovery.get("scenes", []):
        if not isinstance(scene, dict):
            continue
        assets = scene.get("assets") or {}
        if not all(name in assets for name in ("red", "green", "blue", "scl")):
            continue
        tile = scene.get("mgrs_tile") or extract_mgrs_tile(str(scene.get("id") or ""))
        if not tile:
            raise MosaicManifestError(f"Identifiant MGRS absent pour la scène {scene.get('id')}.")
        groups[tile].append(scene)

    if not groups:
        raise MosaicManifestError("Aucune scène Sentinel-2 complète avec identifiant MGRS.")

    for scenes in groups.values():
        scenes.sort(key=lambda item: item["datetime"], reverse=True)

    selected: list[tuple[str, dict[str, Any]]] = []
    # Balance the limited preview across UTM zone + latitude band before
    # taking additional 100 km MGRS squares from any one spatial strip.
    spatial_groups: dict[str, list[str]] = defaultdict(list)
    for tile in sorted(groups):
        spatial_groups[tile[:4]].append(tile)
    max_tiles_per_group = max(len(tiles) for tiles in spatial_groups.values())
    for rank in range(max_per_tile):
        for tile_index in range(max_tiles_per_group):
            for spatial_group in sorted(spatial_groups):
                tiles = spatial_groups[spatial_group]
                if tile_index >= len(tiles):
                    continue
                tile = tiles[tile_index]
                if rank < len(groups[tile]) and len(selected) < max_total_scenes:
                    selected.append((tile, groups[tile][rank]))
            if len(selected) >= max_total_scenes:
                break
        if len(selected) >= max_total_scenes:
            break

    prepared = []
    regions: set[str] = set()
    buckets: set[str] = set()
    for tile, scene in selected:
        prepared_assets = {}
        for band in ("red", "green", "blue", "scl"):
            asset = scene["assets"][band]
            normalized = normalize_public_asset(f"s3://{asset['bucket']}/{asset['key']}")
            if normalized["region"] != asset["region"]:
                raise MosaicManifestError(f"Région incohérente pour {scene.get('id')} / {band}.")
            regions.add(asset["region"])
            buckets.add(asset["bucket"])
            prepared_assets[band] = f"/vsis3/{asset['bucket']}/{asset['key']}"
        prepared.append({
            "id": scene["id"],
            "mgrs_tile": tile,
            "datetime": scene["datetime"],
            "cloud_cover_percent": scene.get("cloud_cover_percent"),
            "bbox": scene.get("bbox"),
            "assets": prepared_assets,
        })

    if len(regions) != 1 or len(buckets) != 1:
        raise MosaicManifestError(
            "Le lot mosaïque doit utiliser un seul bucket et une seule région S3 pour GDAL."
        )
    prepared.sort(key=lambda item: item["datetime"])
    counts: dict[str, int] = defaultdict(int)
    for scene in prepared:
        counts[scene["mgrs_tile"]] += 1

    result = {
        "schema_version": 1,
        "source": "AWS Open Data / Element 84 Earth Search — Sentinel-2 C1 L2A COG",
        "area": "NE",
        "boundary": "official Niger ADM0 polygon",
        "access": "anonymous read-only GDAL /vsis3",
        "bucket": next(iter(buckets)),
        "region": next(iter(regions)),
        "selection": {
            "max_per_mgrs_tile": max_per_tile,
            "max_total_scenes": max_total_scenes,
            "mgrs_tile_count": len(counts),
            "scene_count": len(prepared),
            "scenes_per_tile": dict(sorted(counts.items())),
        },
        "scenes": prepared,
    }
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return result


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--discovery", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--max-per-tile", type=int, default=3)
    parser.add_argument("--max-total-scenes", type=int, default=60)
    args = parser.parse_args()
    try:
        result = prepare_mosaic_manifest(
            args.discovery, args.output, args.max_per_tile, args.max_total_scenes
        )
        print(
            f"{result['selection']['scene_count']} scène(s) retenue(s) sur "
            f"{result['selection']['mgrs_tile_count']} tuile(s) MGRS."
        )
        return 0
    except (MosaicManifestError, CatalogError, OSError, ValueError, KeyError) as error:
        print(f"Erreur préparation mosaïque publique : {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
