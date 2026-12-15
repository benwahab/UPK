#!/usr/bin/env python3
"""Inspect real public Sentinel-2 COG metadata and valid in-country raster windows."""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

import numpy as np
import rasterio
from rasterio.features import geometry_mask
from rasterio.transform import from_bounds
from rasterio.warp import transform_geom
from rasterio.windows import Window, transform as window_transform

try:
    from .discover_public_scenes import CatalogError, normalize_public_asset
except ImportError:  # direct script execution
    from discover_public_scenes import CatalogError, normalize_public_asset

INVALID_SCL = (0, 1, 3, 8, 9, 10, 11)


class InspectionError(RuntimeError):
    pass


def load_boundary(path: Path) -> dict[str, Any]:
    document = json.loads(path.read_text(encoding="utf-8"))
    features = document.get("features")
    if not isinstance(features, list) or len(features) != 1:
        raise InspectionError("La frontière doit contenir exactement une entité.")
    feature = features[0]
    properties = feature.get("properties") or {}
    geometry = feature.get("geometry") or {}
    if properties.get("country_code") != "NE" or properties.get("level") != "ADM0":
        raise InspectionError("La géométrie fournie n'est pas la frontière ADM0 du Niger.")
    if geometry.get("type") != "Polygon":
        raise InspectionError("La frontière du Niger doit être un Polygon.")
    ring = (geometry.get("coordinates") or [[]])[0]
    if len(ring) < 4 or ring[0] != ring[-1]:
        raise InspectionError("Anneau extérieur du Niger invalide ou non fermé.")
    return geometry


def read_valid_in_country_window(dataset: Any, geometry: dict[str, Any]) -> dict[str, Any]:
    """Find a small window whose pixel centres are inside Niger and contain data."""
    projected = transform_geom("EPSG:4326", dataset.crs, geometry)
    coarse_size = 64
    coarse_transform = from_bounds(*dataset.bounds, coarse_size, coarse_size)
    coarse_inside = geometry_mask(
        [projected], out_shape=(coarse_size, coarse_size),
        transform=coarse_transform, invert=True, all_touched=False,
    )
    candidates = np.argwhere(coarse_inside)
    if not len(candidates):
        raise InspectionError("Cette scène ne recoupe aucun pixel intérieur au Niger.")

    center = (coarse_size - 1) / 2
    candidates = sorted(
        candidates.tolist(),
        key=lambda point: (point[0] - center) ** 2 + (point[1] - center) ** 2,
    )
    width = min(256, dataset.width)
    height = min(256, dataset.height)
    coarse_xres = (dataset.bounds.right - dataset.bounds.left) / coarse_size
    coarse_yres = (dataset.bounds.top - dataset.bounds.bottom) / coarse_size

    for coarse_row, coarse_col in candidates[:16]:
        x = dataset.bounds.left + (coarse_col + 0.5) * coarse_xres
        y = dataset.bounds.top - (coarse_row + 0.5) * coarse_yres
        row, col = dataset.index(x, y)
        col_off = min(max(0, col - width // 2), dataset.width - width)
        row_off = min(max(0, row - height // 2), dataset.height - height)
        window = Window(col_off, row_off, width, height)
        sample = dataset.read(1, window=window, masked=True)
        inside = geometry_mask(
            [projected], out_shape=(height, width),
            transform=window_transform(window, dataset.transform),
            invert=True, all_touched=False,
        )
        valid = ~np.ma.getmaskarray(sample) & inside & (np.asarray(sample.data) > 0)
        valid_count = int(np.count_nonzero(valid))
        if valid_count:
            values = np.asarray(sample.data)[valid]
            return {
                "sample_window": {"width": width, "height": height},
                "sample_window_offset": {"column": int(col_off), "row": int(row_off)},
                "sample_valid_pixels_inside_niger": valid_count,
                "sample_min": float(values.min()),
                "sample_max": float(values.max()),
            }
    raise InspectionError("Aucun pixel raster valide trouvé dans les fenêtres testées à l'intérieur du Niger.")


def inspect_manifest(manifest_path: Path, boundary_path: Path, output_path: Path) -> dict[str, Any]:
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    geometry = load_boundary(boundary_path)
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
                    image_structure = dataset.tags(ns="IMAGE_STRUCTURE")
                    if image_structure.get("LAYOUT") != "COG":
                        raise InspectionError(f"{band}: l'actif n'est pas identifié comme COG.")
                    sample = read_valid_in_country_window(dataset, geometry)
                    results.append({
                        "band": band,
                        "bucket": bucket,
                        "crs": str(dataset.crs),
                        "width": dataset.width,
                        "height": dataset.height,
                        "dtype": dataset.dtypes[0],
                        "nodata": dataset.nodata,
                        "transform": list(dataset.transform)[:6],
                        "bounds": list(dataset.bounds),
                        "block_shapes": [list(shape) for shape in dataset.block_shapes],
                        "image_structure": image_structure,
                        "is_cloud_optimized_geotiff": True,
                        **sample,
                        "sample_clear_pixels": (
                            sample["sample_valid_pixels_inside_niger"]
                            if band != "scl" else None
                        ),
                    })
                    if band == "scl":
                        # Re-read the exact accepted window to count clear SCL classes.
                        window = Window(
                            sample["sample_window_offset"]["column"],
                            sample["sample_window_offset"]["row"],
                            sample["sample_window"]["width"],
                            sample["sample_window"]["height"],
                        )
                        scl = dataset.read(1, window=window, masked=True)
                        projected = transform_geom("EPSG:4326", dataset.crs, geometry)
                        inside = geometry_mask(
                            [projected], out_shape=(int(window.height), int(window.width)),
                            transform=window_transform(window, dataset.transform),
                            invert=True, all_touched=False,
                        )
                        valid = ~np.ma.getmaskarray(scl) & inside
                        clear = valid & ~np.isin(np.asarray(scl.data), INVALID_SCL)
                        results[-1]["sample_clear_pixels"] = int(np.count_nonzero(clear))
            except (rasterio.errors.RasterioError, OSError) as error:
                raise InspectionError(f"Lecture raster anonyme impossible pour {band}: {error}") from error

    report = {
        "schema_version": 1,
        "source": manifest.get("source"),
        "scene_id": scene.get("id"),
        "scene_datetime": scene.get("datetime"),
        "collection": scene.get("collection"),
        "result": "anonymous_cog_in_country_window_reads_verified",
        "boundary": "official Niger ADM0 polygon",
        "assets": results,
        "notice": "Remote COG metadata and small windows inside Niger only; no full scene was downloaded.",
    }
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return report


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--boundary", type=Path, default=Path("infra/satellite/niger-boundary.geojson"))
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        report = inspect_manifest(args.manifest, args.boundary, args.output)
        print(f"Lecture COG anonyme validée à l'intérieur du Niger pour {len(report['assets'])} bandes.")
        for asset in report["assets"]:
            print(
                f"{asset['band']}: {asset['width']}x{asset['height']} {asset['crs']} "
                f"{asset['dtype']} — {asset['sample_valid_pixels_inside_niger']} pixels valides"
            )
        return 0
    except (InspectionError, CatalogError, OSError, ValueError, KeyError) as error:
        print(f"Erreur inspection raster public : {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
