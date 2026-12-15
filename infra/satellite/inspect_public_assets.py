#!/usr/bin/env python3
"""Inspect real public Sentinel-2 COG metadata and range-backed raster reads."""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

import numpy as np
import rasterio
from rasterio.windows import Window

try:
    from .discover_public_scenes import CatalogError, normalize_public_asset
except ImportError:  # direct script execution
    from discover_public_scenes import CatalogError, normalize_public_asset


class InspectionError(RuntimeError):
    pass


def inspect_manifest(manifest_path: Path, output_path: Path) -> dict[str, Any]:
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    required = ("blue", "green", "red", "scl")
    scene = next(
        (item for item in manifest.get("scenes", [])
         if isinstance(item.get("assets"), dict)
         and all(name in item["assets"] for name in required)),
        None,
    )
    if scene is None:
        raise InspectionError("Aucune scène ne possède les quatre actifs RGB/SCL.")

    results = []
    for band in required:
        asset = scene["assets"][band]
        bucket, key, region = asset["bucket"], asset["key"], asset["region"]
        # Keep the accepted bucket allowlist as the only route to GDAL's S3 virtual filesystem.
        normalized = normalize_public_asset(f"s3://{bucket}/{key}")
        if normalized["region"] != region:
            raise InspectionError(f"Région S3 incohérente pour {band}.")
        vsi_path = f"/vsis3/{bucket}/{key}"
        with rasterio.Env(
            AWS_NO_SIGN_REQUEST="YES",
            AWS_REGION=region,
            GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
            CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif,.tiff",
        ):
            try:
                with rasterio.open(vsi_path) as dataset:
                    if dataset.count != 1 or dataset.crs is None:
                        raise InspectionError(f"{band}: raster monobande ou CRS absent.")
                    width = min(256, dataset.width)
                    height = min(256, dataset.height)
                    if width < 1 or height < 1:
                        raise InspectionError(f"{band}: dimensions vides.")
                    sample = dataset.read(1, window=Window(0, 0, width, height), masked=True)
                    if sample.size == 0:
                        raise InspectionError(f"{band}: lecture de fenêtre vide.")
                    image_structure = dataset.tags(ns="IMAGE_STRUCTURE")
                    results.append({
                        "band": band,
                        "bucket": bucket,
                        "size_bytes": None,
                        "crs": str(dataset.crs),
                        "width": dataset.width,
                        "height": dataset.height,
                        "dtype": dataset.dtypes[0],
                        "nodata": dataset.nodata,
                        "transform": list(dataset.transform)[:6],
                        "bounds": list(dataset.bounds),
                        "block_shapes": [list(shape) for shape in dataset.block_shapes],
                        "image_structure": image_structure,\n                        "is_cloud_optimized_geotiff": image_structure.get("LAYOUT") == "COG",
                        "sample_window": {"width": width, "height": height},
                        "sample_valid_pixels": int(np.count_nonzero(~np.ma.getmaskarray(sample))),
                        "sample_min": float(sample.min()) if sample.count() else None,
                        "sample_max": float(sample.max()) if sample.count() else None,
                    })
            except (rasterio.errors.RasterioError, OSError) as error:
                raise InspectionError(f"Lecture raster anonyme impossible pour {band}: {error}") from error

    report = {
        "schema_version": 1,
        "source": manifest.get("source"),
        "scene_id": scene.get("id"),
        "scene_datetime": scene.get("datetime"),
        "collection": scene.get("collection"),
        "result": "anonymous_geotiff_window_reads_verified",
        "assets": results,
        "notice": "Remote metadata and small raster windows only; no full scene was downloaded.",
    }
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return report


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        report = inspect_manifest(args.manifest, args.output)
        print(f"Lecture raster distante anonyme validée pour {len(report['assets'])} bandes.")
        for asset in report["assets"]:
            print(f"{asset['band']}: {asset['width']}x{asset['height']} {asset['crs']} {asset['dtype']}")
        return 0
    except (InspectionError, CatalogError, OSError, ValueError, KeyError) as error:
        print(f"Erreur inspection raster public : {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
