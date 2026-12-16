#!/usr/bin/env python3
"""Controlled diagnosis of Sentinel-2 -> XYZ WebP defects on a few tiles.

Nothing is published and nothing is written to R2. For every requested XYZ tile
(z/x/y) the script finds the intersecting scenes in a discovery manifest, records
COG metadata (blocks, overviews, scales/offsets, nodata), and renders the same
tile with several documented parameter sets so that defects can be attributed
to a mechanism (resampling, missing BOA offset, scene assembly) by evidence:

  current      bilinear from full resolution, no offset (production behaviour)
  average      average from full resolution, no offset
  ovr_bilinear bilinear from the best COG overview, no offset
  average_off  average from full resolution + BOA offset (-1000 DN)
  native       raw read of the source window in the native UTM grid (truth)

It also compares scene assembly: "latest wins" (production) versus a per-pixel
median of all clear observations. Metrics detect banding and flat areas.
"""
from __future__ import annotations

import argparse
import json
import sys
import urllib.request
from pathlib import Path
from typing import Any

import numpy as np
import rasterio
from PIL import Image, ImageDraw
from rasterio.features import geometry_mask
from rasterio.transform import from_bounds
from rasterio.warp import Resampling, reproject, transform_bounds, transform_geom

try:
    from .build_xyz_tiles import INVALID_SCL, TILE_SIZE, WEB_MERCATOR, load_boundary, tile_bounds
except ImportError:  # direct script execution
    from build_xyz_tiles import INVALID_SCL, TILE_SIZE, WEB_MERCATOR, load_boundary, tile_bounds

STAC_ITEM = "https://earth-search.aws.element84.com/v1/collections/sentinel-2-c1-l2a/items/{id}"
BOA_OFFSET = 1000.0


def vsi(asset: dict[str, Any]) -> str:
    return f"/vsis3/{asset['bucket']}/{asset['key']}"


def warp(src, transform, resampling: Resampling) -> np.ndarray:
    dest = np.zeros((TILE_SIZE, TILE_SIZE), dtype=np.uint16)
    reproject(
        source=rasterio.band(src, 1), destination=dest,
        src_transform=src.transform, src_crs=src.crs, src_nodata=src.nodata,
        dst_transform=transform, dst_crs=WEB_MERCATOR, dst_nodata=0,
        resampling=resampling, init_dest_nodata=True, num_threads=2, warp_mem_limit=256,
    )
    return dest


def to_rgb(red, green, blue, clear, offset: float) -> np.ndarray:
    out = np.zeros((TILE_SIZE, TILE_SIZE, 4), dtype=np.uint8)
    for index, band in enumerate((red, green, blue)):
        value = band.astype(np.float32)
        if offset:
            value = np.maximum(value - offset, 0)
        scaled = np.clip(value / 10000.0, 0, 1)
        out[:, :, index][clear] = np.rint(np.power(scaled, 1 / 1.15)[clear] * 255).astype(np.uint8)
    out[:, :, 3][clear] = 255
    return out


def metrics(rgba: np.ndarray) -> dict[str, Any]:
    alpha = rgba[:, :, 3] == 255
    if not alpha.any():
        return {"valid_pixels": 0}
    gray = rgba[:, :, :3].astype(np.float32).mean(axis=2)
    gray_nan = np.where(alpha, gray, np.nan)
    with np.errstate(all="ignore"):
        row_mean = np.nanmean(gray_nan, axis=1)
        col_mean = np.nanmean(gray_nan, axis=0)
    row_diff = np.nanmean(np.abs(np.diff(row_mean[~np.isnan(row_mean)]))) if np.count_nonzero(~np.isnan(row_mean)) > 1 else 0.0
    col_diff = np.nanmean(np.abs(np.diff(col_mean[~np.isnan(col_mean)]))) if np.count_nonzero(~np.isnan(col_mean)) > 1 else 0.0
    flat = total = 0
    for r in range(0, TILE_SIZE, 8):
        for c in range(0, TILE_SIZE, 8):
            block_valid = alpha[r:r + 8, c:c + 8]
            if block_valid.all():
                total += 1
                if gray[r:r + 8, c:c + 8].std() < 0.5:
                    flat += 1
    values = gray[alpha]
    return {
        "valid_pixels": int(alpha.sum()),
        "mean": round(float(values.mean()), 2), "std": round(float(values.std()), 2),
        "p2": round(float(np.percentile(values, 2)), 1), "p98": round(float(np.percentile(values, 98)), 1),
        "row_to_col_variation_ratio": round(float(row_diff / col_diff), 3) if col_diff else None,
        "flat_block_fraction": round(flat / total, 4) if total else None,
    }


def stac_properties(item_id: str) -> dict[str, Any]:
    try:
        request = urllib.request.Request(STAC_ITEM.format(id=item_id), headers={"User-Agent": "UPK-diagnose/1.0"})
        with urllib.request.urlopen(request, timeout=45) as response:
            item = json.loads(response.read().decode("utf-8"))
        props = item.get("properties", {})
        red = (item.get("assets", {}).get("red") or {}).get("raster:bands", [{}])[0]
        return {
            "processing_baseline": props.get("s2:processing_baseline"),
            "product_type": props.get("s2:product_type"),
            "nodata_pixel_percentage": props.get("s2:nodata_pixel_percentage"),
            "red_raster_bands": red,
        }
    except Exception as error:  # diagnostic only
        return {"error": str(error)}


def label(image: Image.Image, text: str) -> Image.Image:
    canvas = Image.new("RGB", (image.width, image.height + 14), (30, 30, 30))
    canvas.paste(image, (0, 14))
    ImageDraw.Draw(canvas).text((3, 1), text, fill=(255, 255, 255))
    return canvas


def render(rgba: np.ndarray, scale: int = 2) -> Image.Image:
    background = np.full((TILE_SIZE, TILE_SIZE, 3), (255, 0, 255), dtype=np.uint8)  # magenta = transparent
    alpha = rgba[:, :, 3] == 255
    background[alpha] = rgba[:, :, :3][alpha]
    return Image.fromarray(background).resize((TILE_SIZE * scale, TILE_SIZE * scale), Image.NEAREST)


def best_overview_level(src, ground_ratio: float) -> int | None:
    factors = src.overviews(1)
    level = None
    for index, factor in enumerate(factors):
        if factor <= ground_ratio:
            level = index
    return level


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--discovery", type=Path, required=True)
    parser.add_argument("--tiles", default="8/129/118,8/131/118,8/130/118")
    parser.add_argument("--boundary", type=Path, default=Path("infra/satellite/niger-boundary.geojson"))
    parser.add_argument("--output-dir", type=Path, required=True)
    parser.add_argument("--max-scenes-per-tile", type=int, default=4)
    args = parser.parse_args()

    boundary = load_boundary(args.boundary)
    boundary_3857 = transform_geom("EPSG:4326", WEB_MERCATOR, boundary)
    scenes = json.loads(args.discovery.read_text(encoding="utf-8"))["scenes"]
    args.output_dir.mkdir(parents=True, exist_ok=True)
    report: dict[str, Any] = {"tiles": []}
    footprint_cache: dict[str, Any] = {}

    for spec in args.tiles.split(","):
        z, x, y = (int(part) for part in spec.strip().split("/"))
        bounds = tile_bounds(x, y, z)
        transform = from_bounds(*bounds, TILE_SIZE, TILE_SIZE)
        inside = geometry_mask([boundary_3857], out_shape=(TILE_SIZE, TILE_SIZE), transform=transform, invert=True)
        tile_report: dict[str, Any] = {"tile": spec, "country_pixels": int(inside.sum()), "scenes": []}
        found = []
        for scene in scenes:
            key = scene["id"]
            if key not in footprint_cache:
                try:
                    with rasterio.open(vsi(scene["assets"]["red"])) as red:
                        footprint_cache[key] = transform_bounds(red.crs, WEB_MERCATOR, *red.bounds, densify_pts=21)
                except Exception as error:
                    footprint_cache[key] = None
                    print(f"skip {key}: {error}", file=sys.stderr)
            fb = footprint_cache[key]
            if fb and fb[2] > bounds[0] and fb[0] < bounds[2] and fb[3] > bounds[1] and fb[1] < bounds[3]:
                found.append(scene)
        found.sort(key=lambda item: item["datetime"], reverse=True)
        tile_report["intersecting_scene_count"] = len(found)
        stacks: dict[str, list] = {"current": [], "improved": []}
        strips = []
        for scene in found[: args.max_scenes_per_tile]:
            info: dict[str, Any] = {"id": scene["id"], "datetime": scene["datetime"],
                                    "cloud_cover_percent": scene.get("cloud_cover_percent"),
                                    "stac": stac_properties(scene["id"])}
            with rasterio.open(vsi(scene["assets"]["scl"])) as scl_src, \
                    rasterio.open(vsi(scene["assets"]["red"])) as red_src, \
                    rasterio.open(vsi(scene["assets"]["green"])) as green_src, \
                    rasterio.open(vsi(scene["assets"]["blue"])) as blue_src:
                info["red"] = {
                    "crs": str(red_src.crs), "size": [red_src.width, red_src.height],
                    "res": list(red_src.res), "dtype": red_src.dtypes[0], "nodata": red_src.nodata,
                    "block_shapes": [list(s) for s in red_src.block_shapes],
                    "overviews": red_src.overviews(1), "scales": list(red_src.scales),
                    "offsets": list(red_src.offsets), "tags": red_src.tags(),
                    "compression": red_src.compression.value if red_src.compression else None,
                }
                info["scl"] = {"size": [scl_src.width, scl_src.height], "res": list(scl_src.res),
                               "nodata": scl_src.nodata, "overviews": scl_src.overviews(1)}
                scl = np.zeros((TILE_SIZE, TILE_SIZE), dtype=np.uint16)
                reproject(rasterio.band(scl_src, 1), scl, src_transform=scl_src.transform, src_crs=scl_src.crs,
                          src_nodata=scl_src.nodata, dst_transform=transform, dst_crs=WEB_MERCATOR,
                          dst_nodata=0, resampling=Resampling.nearest, init_dest_nodata=True)
                clear = inside & ~np.isin(scl, INVALID_SCL)
                info["scl_histogram_inside"] = {str(int(v)): int(n) for v, n in zip(*np.unique(scl[inside], return_counts=True))}
                info["clear_pixels"] = int(clear.sum())
                if not clear.any():
                    tile_report["scenes"].append(info)
                    continue
                ground_ratio = ((bounds[2] - bounds[0]) / TILE_SIZE) / red_src.res[0] * 0.9
                level = best_overview_level(red_src, ground_ratio)
                info["overview_level_used"] = level
                variants: dict[str, np.ndarray] = {}
                bands_full = [warp(s, transform, Resampling.bilinear) for s in (red_src, green_src, blue_src)]
                valid_full = clear & (bands_full[0] > 0) & (bands_full[1] > 0) & (bands_full[2] > 0)
                variants["current"] = to_rgb(*bands_full, valid_full, 0)
                bands_avg = [warp(s, transform, Resampling.average) for s in (red_src, green_src, blue_src)]
                valid_avg = clear & (bands_avg[0] > 0) & (bands_avg[1] > 0) & (bands_avg[2] > 0)
                variants["average"] = to_rgb(*bands_avg, valid_avg, 0)
                variants["average_off"] = to_rgb(*bands_avg, valid_avg, BOA_OFFSET)
                if level is not None:
                    ovr = []
                    for band_name in ("red", "green", "blue"):
                        with rasterio.open(vsi(scene["assets"][band_name]), overview_level=level) as o:
                            ovr.append(warp(o, transform, Resampling.bilinear))
                    valid_ovr = clear & (ovr[0] > 0) & (ovr[1] > 0) & (ovr[2] > 0)
                    variants["ovr_bilinear"] = to_rgb(*ovr, valid_ovr, 0)
                info["metrics"] = {name: metrics(img) for name, img in variants.items()}
                info["raw_dn_inside_clear"] = {
                    "red_min": int(bands_avg[0][valid_avg].min()) if valid_avg.any() else None,
                    "red_median": float(np.median(bands_avg[0][valid_avg])) if valid_avg.any() else None,
                    "red_p99": float(np.percentile(bands_avg[0][valid_avg], 99)) if valid_avg.any() else None,
                    "saturated_fraction": float((bands_avg[0][valid_avg] >= 10000).mean()) if valid_avg.any() else None,
                }
                stacks["current"].append((scene["datetime"], variants["current"]))
                stacks["improved"].append((scene["datetime"], bands_avg, valid_avg))
                # Native-grid source crop for ground truth (decimated read, overview-based).
                native_bounds = transform_bounds(WEB_MERCATOR, red_src.crs, *bounds, densify_pts=21)
                window = rasterio.windows.from_bounds(*native_bounds, transform=red_src.transform)
                native = [s.read(1, window=window, out_shape=(TILE_SIZE, TILE_SIZE), boundless=True, fill_value=0,
                                 resampling=Resampling.average).astype(np.uint16) for s in (red_src, green_src, blue_src)]
                nvalid = (native[0] > 0) & (native[1] > 0) & (native[2] > 0)
                variants["native_utm_view"] = to_rgb(*native, nvalid, 0)
                wanted = ("current", "average", "ovr_bilinear", "average_off", "native_utm_view")
                strips.append([label(render(variants[name], 1), f"{scene['datetime'][:10]} {name}")
                               for name in wanted if name in variants])
            tile_report["scenes"].append(info)

        if strips:
            width = max(sum(i.width for i in row) for row in strips)
            height = sum(row[0].height for row in strips)
            sheet = Image.new("RGB", (width, height), (0, 0, 0))
            top = 0
            for row in strips:
                left = 0
                for image in row:
                    sheet.paste(image, (left, top))
                    left += image.width
                top += row[0].height
            sheet.save(args.output_dir / f"variants-{z}-{x}-{y}.png")
        # Assembly comparison: latest wins (production) vs per-pixel median of clear observations.
        if stacks["current"]:
            ordered = sorted(stacks["current"], key=lambda item: item[0])
            latest = np.zeros((TILE_SIZE, TILE_SIZE, 4), dtype=np.uint8)
            for _, img in ordered:
                mask = img[:, :, 3] == 255
                latest[mask] = img[mask]
            median = np.zeros_like(latest)
            if stacks["improved"]:
                cube = np.stack([np.stack([np.where(valid, b.astype(np.float32), np.nan) for b in bands]) for _, bands, valid in stacks["improved"]])
                with np.errstate(all="ignore"):
                    med = np.nanmedian(cube, axis=0)
                ok = ~np.isnan(med[0])
                filled = np.nan_to_num(med).astype(np.uint16)
                median = to_rgb(filled[0], filled[1], filled[2], ok, BOA_OFFSET)
            tile_report["assembly_metrics"] = {"latest_wins_current": metrics(latest), "median_improved": metrics(median)}
            pair = Image.new("RGB", (TILE_SIZE * 4 + 8, TILE_SIZE * 2 + 14), (0, 0, 0))
            pair.paste(label(render(latest, 2), "latest wins (current)"), (0, 0))
            pair.paste(label(render(median, 2), "median clear + offset"), (TILE_SIZE * 2 + 8, 0))
            pair.save(args.output_dir / f"assembly-{z}-{x}-{y}.png")
        report["tiles"].append(tile_report)
        print(f"{spec}: {len(found)} scènes, {len(tile_report['scenes'])} analysées", flush=True)

    (args.output_dir / "diagnosis.json").write_text(json.dumps(report, indent=2, default=str) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
