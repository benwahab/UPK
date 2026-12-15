#!/usr/bin/env python3
"""Build a cloud-masked natural-colour composite from locally staged, aligned S2 bands.

This is the deterministic raster-composition stage. Acquisition and reprojection of
Copernicus JP2 assets into a common grid are deliberately separate prerequisites.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

import numpy as np
import rasterio
from rasterio.features import geometry_mask
from rasterio.warp import transform_geom

# SCL: saturated/defective, cloud shadow, medium/high cloud, cirrus, snow/ice.
INVALID_SCL = (0, 1, 3, 8, 9, 10, 11)
REFLECTANCE_MAX = 10000.0


class ComposeError(RuntimeError):
    pass


def load_boundary(path: Path) -> dict[str, Any]:
    document = json.loads(path.read_text(encoding="utf-8"))
    features = document.get("features")
    if not isinstance(features, list) or len(features) != 1:
        raise ComposeError("La frontière doit contenir exactement une entité.")
    feature = features[0]
    props = feature.get("properties") or {}
    geometry = feature.get("geometry") or {}
    if props.get("country_code") != "NE" or props.get("level") != "ADM0":
        raise ComposeError("La frontière fournie n'est pas le Niger ADM0.")
    if geometry.get("type") != "Polygon":
        raise ComposeError("La frontière du Niger doit être un Polygon.")
    ring = (geometry.get("coordinates") or [[]])[0]
    if len(ring) < 4 or ring[0] != ring[-1]:
        raise ComposeError("Anneau extérieur du Niger invalide ou non fermé.")
    return geometry


def _read_scene(scene: dict[str, Any]) -> tuple[dict[str, np.ndarray], dict[str, Any]]:
    bands: dict[str, np.ndarray] = {}
    profile = None
    for name in ("red", "green", "blue", "scl"):
        path = Path(scene["assets"][name])
        with rasterio.open(path) as dataset:
            if dataset.count != 1:
                raise ComposeError(f"{name}: une seule bande est attendue ({path}).")
            if dataset.crs is None:
                raise ComposeError(f"{name}: projection absente ({path}).")
            current = {
                "crs": dataset.crs,
                "transform": dataset.transform,
                "width": dataset.width,
                "height": dataset.height,
            }
            if profile is None:
                profile = current
            elif current != profile:
                raise ComposeError(f"Les bandes de la scène {scene.get('id')} ne sont pas alignées.")
            bands[name] = dataset.read(1, masked=False)
    return bands, profile


def compose(manifest_path: Path, boundary_path: Path, output_path: Path) -> dict[str, Any]:
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    scenes = manifest.get("scenes")
    if not isinstance(scenes, list) or not scenes:
        raise ComposeError("Le manifeste ne contient aucune scène préparée.")
    boundary = load_boundary(boundary_path)

    ordered = sorted(scenes, key=lambda item: item["datetime"])
    composite = None
    valid_total = np.zeros((1,), dtype=np.uint64)
    base_profile = None
    scene_stats = []

    for scene in ordered:
        bands, profile = _read_scene(scene)
        if base_profile is None:
            base_profile = profile
            shape = (profile["height"], profile["width"])
            composite = np.zeros((4, *shape), dtype=np.uint8)
            inside = geometry_mask(
                [transform_geom("EPSG:4326", profile["crs"], boundary)],
                out_shape=shape, transform=profile["transform"], invert=True,
                all_touched=False,
            )
            if not inside.any():
                raise ComposeError("La grille ne recoupe pas la frontière du Niger.")
            valid_total = np.zeros(shape, dtype=bool)
        elif profile != base_profile:
            raise ComposeError(
                "Les scènes ne partagent pas la même grille. Reprojeter chaque scène "
                "sur une grille commune avant la composition."
            )

        scl = bands["scl"]
        clear = inside & ~np.isin(scl, INVALID_SCL)
        for name in ("red", "green", "blue"):
            clear &= np.isfinite(bands[name]) & (bands[name] > 0)
        newly_valid = clear & ~valid_total
        # Newer clear observations replace older observations; cloudy pixels never erase.
        for index, name in enumerate(("red", "green", "blue")):
            scaled = np.clip(bands[name].astype(np.float32) / REFLECTANCE_MAX, 0, 1)
            rgb = np.rint(np.power(scaled, 1 / 1.15) * 255).astype(np.uint8)
            composite[index, clear] = rgb[clear]
        composite[3, clear] = 255
        valid_total |= clear
        scene_stats.append({
            "id": scene.get("id"),
            "datetime": scene["datetime"],
            "clear_pixels": int(clear.sum()),
            "newly_covered_pixels": int(newly_valid.sum()),
        })

    if composite is None or not valid_total.any():
        raise ComposeError("Aucun pixel clair valide à l'intérieur du Niger.")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    profile = {
        "driver": "GTiff", "width": base_profile["width"],
        "height": base_profile["height"], "count": 4, "dtype": "uint8",
        "crs": base_profile["crs"], "transform": base_profile["transform"],
        "compress": "DEFLATE", "predictor": 2, "tiled": True,
        "blockxsize": 256, "blockysize": 256,
    }
    with rasterio.open(output_path, "w", **profile) as destination:
        destination.write(composite)
        destination.colorinterp = (
            rasterio.enums.ColorInterp.red, rasterio.enums.ColorInterp.green,
            rasterio.enums.ColorInterp.blue, rasterio.enums.ColorInterp.alpha,
        )
        destination.write_mask((composite[3] > 0).astype(np.uint8) * 255)

    return {
        "schema_version": 1,
        "product": "UPK Niger Sentinel-2 natural-colour composite",
        "boundary": "official Niger ADM0 polygon",
        "crs": str(base_profile["crs"]),
        "width": base_profile["width"], "height": base_profile["height"],
        "valid_pixel_count": int(valid_total.sum()),
        "scene_count": len(scene_stats), "scenes": scene_stats,
        "source": "Copernicus Sentinel-2 L2A",
        "attribution": "Contains modified Copernicus Sentinel data.",\n        "reflectance_scale_dn": REFLECTANCE_MAX,
        "output": str(output_path),
        "limitations": [
            "Inputs must already be orthorectified and aligned to one identical grid.",
            "This stage does not download assets, mosaic UTM zones, create XYZ tiles, or publish to R2.",
        ],
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--boundary", type=Path, default=Path("infra/satellite/niger-boundary.geojson"))
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--report", type=Path)
    args = parser.parse_args()
    try:
        report = compose(args.manifest, args.boundary, args.output)
        if args.report:
            args.report.parent.mkdir(parents=True, exist_ok=True)
            args.report.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"Composition créée : {args.output} ({report['valid_pixel_count']} pixels valides)")
        return 0
    except (ComposeError, OSError, ValueError, KeyError, rasterio.errors.RasterioError) as error:
        print(f"Erreur de composition satellite : {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
