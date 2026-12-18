#!/usr/bin/env python3
"""Reproject Sentinel-2 scenes directly into versioned XYZ WebP tiles.

Processing is tile-first: no country-wide 10 m raster is allocated. Every source
band is warped into a 256px EPSG:3857 tile grid, and the exact Niger polygon is
applied before encoding. Visible-band values use the Sentinel-2 DN reflectance
scale of 10000. Inputs may be local rasters or remote GDAL-readable COG paths.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import sys
import time
import warnings
from pathlib import Path
from typing import Any

import numpy as np
import rasterio
from PIL import Image
from rasterio.features import geometry_mask
from rasterio.transform import from_bounds
from rasterio.warp import Resampling, reproject, transform_bounds, transform_geom

WEB_MERCATOR = "EPSG:3857"
WEB_LIMIT = 20037508.342789244
TILE_SIZE = 256
INVALID_SCL = (0, 1, 3, 8, 9, 10, 11)
# Fallback pass: SCL classes 3 (cloud shadow) and 11 (snow/ice) are routinely assigned to dune shadows and bright sand in
# the Sahel/Sahara (Niger has no snow). They are rejected first, but used for pixels that would otherwise stay empty.
FALLBACK_SCL = (3, 11)
HARD_INVALID_SCL = tuple(v for v in INVALID_SCL if v not in FALLBACK_SCL)
REFLECTANCE_MAX = 10000.0
DEFAULT_SCALE = 1.0 / REFLECTANCE_MAX
# True-colour display gain (measured: 2.5 saturates >40 % of Saharan tiles; 1.8 keeps sand < 0.55): BOA reflectance of
# natural scenes is 0.0-0.5 and is multiplied by the gain before 8-bit encoding.
TRUE_COLOR_GAIN = 1.8
ALGORITHM = "sentinel-tile-v4"


def dn_to_reflectance(dn: np.ndarray, scale: float, offset: float) -> np.ndarray:
    """Convert stored DN to BOA reflectance with the COG's own scale/offset.

    Processing baseline >= 04.00 stores DN = reflectance * 10000 + 1000, which the
    COG declares as scale 0.0001 / offset -0.1. DN 0 is nodata and stays 0.
    """
    value = dn.astype(np.float32) * np.float32(scale) + np.float32(offset)
    return np.where(dn > 0, np.clip(value, 0.0, 1.0), 0.0).astype(np.float32)


def dataset_scale_offset(dataset) -> tuple[float, float]:
    """Return (scale, offset) declared by the raster; undeclared means plain DN/10000."""
    scale = (dataset.scales or (1.0,))[0]
    offset = (dataset.offsets or (0.0,))[0]
    if scale == 1.0 and offset == 0.0:
        return DEFAULT_SCALE, 0.0
    return float(scale), float(offset)


def encode_true_color(reflectance: np.ndarray) -> np.ndarray:
    """Encode reflectance (3, H, W) to uint8 using the documented true-colour gain."""
    return np.rint(np.clip(reflectance * TRUE_COLOR_GAIN, 0.0, 1.0) * 255).astype(np.uint8)


class TileBuildError(RuntimeError):
    pass


def load_boundary(path: Path) -> dict[str, Any]:
    document = json.loads(path.read_text(encoding="utf-8"))
    features = document.get("features")
    if not isinstance(features, list) or len(features) != 1:
        raise TileBuildError("La frontière doit contenir exactement une entité.")
    feature = features[0]
    props = feature.get("properties") or {}
    geometry = feature.get("geometry") or {}
    if props.get("country_code") != "NE" or props.get("level") != "ADM0":
        raise TileBuildError("La frontière fournie n'est pas le Niger ADM0.")
    if geometry.get("type") != "Polygon":
        raise TileBuildError("La frontière du Niger doit être un Polygon.")
    ring = (geometry.get("coordinates") or [[]])[0]
    if len(ring) < 4 or ring[0] != ring[-1]:
        raise TileBuildError("Anneau extérieur du Niger invalide ou non fermé.")
    return geometry


def tile_range(geometry_3857: dict[str, Any], zoom: int) -> tuple[range, range]:
    """Return the rectangular XYZ candidate range; polygon masking remains exact."""
    coords = geometry_3857["coordinates"][0]
    xs = [point[0] for point in coords]
    ys = [point[1] for point in coords]
    n = 1 << zoom

    def x_for(value: float) -> int:
        return min(n - 1, max(0, int(math.floor((value + WEB_LIMIT) / (2 * WEB_LIMIT) * n))))

    def y_for(value: float) -> int:
        return min(n - 1, max(0, int(math.floor((WEB_LIMIT - value) / (2 * WEB_LIMIT) * n))))

    return range(x_for(min(xs)), x_for(max(xs)) + 1), range(y_for(max(ys)), y_for(min(ys)) + 1)


def shard_columns(x_range: range, shard: tuple[int, int] | None) -> range:
    """Contiguous block of tile columns for shard (index, count); None keeps every column."""
    if shard is None:
        return x_range
    index, count = shard
    if count < 1 or not 0 <= index < count:
        raise TileBuildError("Fragment de traitement invalide.")
    total = len(x_range)
    start = x_range.start + (index * total) // count
    stop = x_range.start + ((index + 1) * total) // count
    return range(start, stop)


def tile_bounds(x: int, y: int, zoom: int) -> tuple[float, float, float, float]:
    span = (2 * WEB_LIMIT) / (1 << zoom)
    left = -WEB_LIMIT + x * span
    top = WEB_LIMIT - y * span
    return left, top - span, left + span, top


_OVERVIEW_CACHE: dict[tuple[str, int], Any] = {}


def close_overview_cache() -> None:
    for dataset in _OVERVIEW_CACHE.values():
        dataset.close()
    _OVERVIEW_CACHE.clear()


def overview_for(dataset, transform):
    """Return the COG overview whose decimation does not exceed the output ratio.

    rasterio.warp.reproject() reads full resolution even when a tile covers ~60 source
    pixels per output pixel (zoom 8), which is slow and noisy. Measured on real scenes,
    reading the matching overview gives the same image (luminance within 1 %) at a
    fraction of the I/O. Local test rasters without overviews fall back to full resolution.
    """
    try:
        factors = dataset.overviews(1)
    except (rasterio.errors.RasterioError, OSError):
        return dataset
    if not factors or not dataset.res[0]:
        return dataset
    ratio = abs(transform.a) * 0.9 / dataset.res[0]  # 0.9 ~ cos(latitude) lower bound for Niger
    level = None
    for index, factor in enumerate(factors):
        if factor <= ratio:
            level = index
    if level is None:
        return dataset
    key = (dataset.name, level)
    cached = _OVERVIEW_CACHE.get(key)
    if cached is None:
        cached = rasterio.open(dataset.name, overview_level=level)
        _OVERVIEW_CACHE[key] = cached
    return cached


def warp_band(dataset: rasterio.io.DatasetReader, transform, *, categorical: bool) -> np.ndarray:
    """Warp one band, reopening the source and retrying transient remote-read failures."""
    last_error = None
    for attempt in range(5):
        reopened = None
        source = overview_for(dataset, transform)
        if attempt:
            try:
                reopened = rasterio.open(dataset.name)
                source = overview_for(reopened, transform)
            except (rasterio.errors.RasterioError, OSError) as error:
                last_error = error
                delay = min(16, 2 ** attempt)
                print(f"Réouverture raster échouée ({attempt}/4) : {error}; nouvel essai dans {delay}s.",
                      file=sys.stderr, flush=True)
                time.sleep(delay)
                continue
        try:
            destination = np.zeros((TILE_SIZE, TILE_SIZE), dtype=np.uint16)
            reproject(
                source=rasterio.band(source, 1), destination=destination,
                src_transform=source.transform, src_crs=source.crs,
                src_nodata=source.nodata, dst_transform=transform,
                dst_crs=WEB_MERCATOR, dst_nodata=0,
                resampling=Resampling.nearest if categorical else Resampling.bilinear,
                init_dest_nodata=True, num_threads=2, warp_mem_limit=64,
            )
            return destination
        except (rasterio.errors.RasterioError, OSError) as error:
            last_error = error
            if attempt == 4:
                break
            delay = min(16, 2 ** (attempt + 1))
            print(f"Lecture raster échouée (tentative {attempt + 1}/5) : {error}; nouvel essai dans {delay}s.",
                  file=sys.stderr, flush=True)
            time.sleep(delay)
        finally:
            if reopened is not None:
                reopened.close()
    raise TileBuildError(f"Lecture/reprojection impossible après 5 tentatives pour {dataset.name}: {last_error}")

def _atomic_write_json(path: Path, payload: dict[str, Any]) -> None:
    """Write a checkpoint atomically so interrupted runs never leave valid-looking partial state."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(f".{path.name}.{os.getpid()}.tmp")
    try:
        temporary.write_text(json.dumps(payload, ensure_ascii=False, sort_keys=True) + "\n",
                             encoding="utf-8")
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)


def _tile_input_digest(opened, bounds: tuple[float, float, float, float], boundary_digest: str) -> str:
    """Fingerprint only source granules intersecting one tile for safe incremental reuse."""
    sources = []
    for scene, datasets, granule_bounds_3857 in opened:
        for granule_index, source_bounds in enumerate(granule_bounds_3857):
            if not (source_bounds[2] > bounds[0] and source_bounds[0] < bounds[2]
                    and source_bounds[3] > bounds[1] and source_bounds[1] < bounds[3]):
                continue
            assets = {}
            for band, band_datasets in datasets.items():
                dataset = band_datasets[granule_index]
                assets[band] = {
                    "path": dataset.name, "crs": dataset.crs.to_string(),
                    "transform": tuple(dataset.transform), "width": dataset.width,
                    "height": dataset.height, "nodata": dataset.nodata,
                }
            sources.append({
                "scene_id": scene.get("id"), "datetime": scene.get("datetime"),
                "granule_index": granule_index, "assets": assets,
            })
    payload = {
        "algorithm": ALGORITHM,
        "boundary_sha256": boundary_digest,
        "sources": sources,
    }
    canonical = json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def build_tiles(manifest_path: Path, boundary_path: Path, output_dir: Path,
                revision: str, min_zoom: int, max_zoom: int,
                max_candidate_tiles: int, resume: bool = False,
                only_tiles: set[tuple[int, int, int]] | None = None,
                shard: tuple[int, int] | None = None,
                refill_from: Path | None = None) -> dict[str, Any]:
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    scenes = manifest.get("scenes")
    if not isinstance(scenes, list) or not scenes:
        raise TileBuildError("Le manifeste ne contient aucune scène locale préparée.")
    if not revision or any(char not in "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_" for char in revision):
        raise TileBuildError("Identifiant de révision invalide.")
    if min_zoom < 0 or max_zoom > 14 or min_zoom > max_zoom:
        raise TileBuildError("Les zooms doivent être compris entre 0 et 14.")
    boundary = load_boundary(boundary_path)
    boundary_3857 = transform_geom("EPSG:4326", WEB_MERCATOR, boundary)
    boundary_digest = hashlib.sha256(boundary_path.read_bytes()).hexdigest()
    ordered = sorted(scenes, key=lambda scene: scene["datetime"])
    # Footprint of the tiles this run will actually build, so a shard only opens
    # (remote header reads) the scenes that can touch it.
    focus = None
    if only_tiles is not None or shard is not None:
        boxes = []
        for zoom in range(min_zoom, max_zoom + 1):
            x_range, y_range = tile_range(boundary_3857, zoom)
            for x in shard_columns(x_range, shard):
                for y in y_range:
                    if only_tiles is None or (zoom, x, y) in only_tiles:
                        boxes.append(tile_bounds(x, y, zoom))
        if boxes:
            focus = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
    opened = []
    try:
        for scene in ordered:
            scene_bbox = scene.get("bbox")
            if focus is not None and isinstance(scene_bbox, list) and len(scene_bbox) == 4:
                sb = transform_bounds("EPSG:4326", WEB_MERCATOR, *scene_bbox)
                if not (sb[2] > focus[0] and sb[0] < focus[2] and sb[3] > focus[1] and sb[1] < focus[3]):
                    continue
            assets = scene.get("assets") or {}
            datasets = {}
            granule_counts = set()
            for name in ("red", "green", "blue", "scl"):
                raw_paths = assets[name] if isinstance(assets[name], list) else [assets[name]]
                if not raw_paths or not all(isinstance(value, str) and value for value in raw_paths):
                    raise TileBuildError(f"Liste d'actifs {name} vide ou invalide.")
                granule_counts.add(len(raw_paths))
                datasets[name] = []
                for raw_path in raw_paths:
                    path = Path(raw_path)
                    dataset = rasterio.open(path)
                    if dataset.count != 1 or dataset.crs is None:
                        dataset.close()
                        raise TileBuildError(f"Actif {name} invalide : {path}")
                    datasets[name].append(dataset)
            if len(granule_counts) != 1:
                raise TileBuildError("Chaque scène doit fournir le même nombre de granules pour RGB et SCL.")
            granule_bounds_3857 = [
                transform_bounds(dataset.crs, WEB_MERCATOR, *dataset.bounds, densify_pts=21)
                for dataset in datasets["red"]
            ]
            opened.append((scene, datasets, granule_bounds_3857))

        output_revision = output_dir / "satellite" / revision
        output_revision.mkdir(parents=True, exist_ok=True)
        checkpoint_root = output_revision / ".checkpoints"
        total_candidates = 0
        published_tiles = 0
        processed_tiles = 0
        build_started = time.monotonic()
        zoom_stats = []
        skipped_reads: list[dict[str, Any]] = []
        for zoom in range(min_zoom, max_zoom + 1):
            x_range, y_range = tile_range(boundary_3857, zoom)
            candidate_count = len(x_range) * len(y_range)
            total_candidates += candidate_count
            if total_candidates > max_candidate_tiles:
                raise TileBuildError(
                    f"Limite de sécurité dépassée : {total_candidates} tuiles candidates "
                    f"(maximum {max_candidate_tiles}). Réduire la plage de zoom."
                )
            zoom_written = 0
            country_pixel_count = 0
            clear_pixel_count = 0
            for x in shard_columns(x_range, shard):
                for y in y_range:
                    if only_tiles is not None and (zoom, x, y) not in only_tiles:
                        continue
                    processed_tiles += 1
                    bounds = tile_bounds(x, y, zoom)
                    transform = from_bounds(*bounds, TILE_SIZE, TILE_SIZE)
                    inside = geometry_mask(
                        [boundary_3857], out_shape=(TILE_SIZE, TILE_SIZE),
                        transform=transform, invert=True, all_touched=False,
                    )
                    if refill_from is not None and inside.any():
                        # Refill mode: only rebuild tiles that are missing or have empty pixels inside the country.
                        previous = refill_from / str(zoom) / str(x) / f"{y}.webp"
                        if previous.is_file():
                            with Image.open(previous) as previous_image:
                                alpha = np.asarray(previous_image.convert("RGBA"))[:, :, 3]
                            if not np.any(inside & (alpha == 0)):
                                continue
                    elif refill_from is not None:
                        continue
                    country_pixels = int(np.count_nonzero(inside))
                    country_pixel_count += country_pixels
                    target = output_revision / str(zoom) / str(x) / f"{y}.webp"
                    checkpoint = checkpoint_root / str(zoom) / str(x) / f"{y}.json"
                    tile_input_digest = _tile_input_digest(opened, bounds, boundary_digest)
                    checkpoint_data = None
                    if resume and checkpoint.is_file():
                        try:
                            candidate = json.loads(checkpoint.read_text(encoding="utf-8"))
                            matches = (
                                candidate.get("input_sha256") == tile_input_digest
                                and candidate.get("revision") == revision
                                and candidate.get("zoom") == zoom
                                and candidate.get("x") == x
                                and candidate.get("y") == y
                                and candidate.get("country_pixels") == country_pixels
                            )
                            cached_clear = candidate.get("clear_pixels")
                            cached_written = candidate.get("written")
                            if matches and isinstance(cached_clear, int) and cached_clear >= 0 and cached_clear <= country_pixels and isinstance(cached_written, bool):
                                if cached_written and target.is_file():
                                    with Image.open(target) as cached_image:
                                        matches = cached_image.format == "WEBP" and cached_image.size == (TILE_SIZE, TILE_SIZE) and np.any(np.asarray(cached_image.convert("RGBA"))[:, :, 3] == 255)
                                elif cached_written:
                                    matches = False
                                if matches:
                                    clear_pixel_count += cached_clear
                                    if cached_written:
                                        zoom_written += 1
                                        published_tiles += 1
                                    if processed_tiles % 10 == 0:
                                        print(f"Progression z{zoom}: {processed_tiles}/{total_candidates} candidates, {published_tiles} tuiles produites (reprise), {time.monotonic() - build_started:.1f}s", flush=True)
                                    continue
                        except (OSError, ValueError, TypeError):
                            pass
                    if not inside.any():
                        if resume:
                            _atomic_write_json(checkpoint, {
                                "input_sha256": tile_input_digest, "revision": revision,
                                "zoom": zoom, "x": x, "y": y,
                                "country_pixels": country_pixels, "clear_pixels": 0,
                                "written": False,
                            })
                        if processed_tiles % 10 == 0:
                            print(f"Progression z{zoom}: {processed_tiles}/{total_candidates} candidates, {published_tiles} tuiles produites, {time.monotonic() - build_started:.1f}s", flush=True)
                        continue
                    # Collect every clear observation, then take the per-pixel median.
                    # "Last date wins" produced date/tone seams along granule edges;
                    # the median is order independent and rejects residual cloud edges.
                    observations = []
                    preferred_masks = []
                    for scene, datasets, granule_bounds_3857 in opened:
                        granule_count = len(datasets["red"])
                        for granule_index in range(granule_count):
                            source_bounds = granule_bounds_3857[granule_index]
                            if not (
                                source_bounds[2] > bounds[0]
                                and source_bounds[0] < bounds[2]
                                and source_bounds[3] > bounds[1]
                                and source_bounds[1] < bounds[3]
                            ):
                                continue
                            try:
                                # Read the compact categorical SCL layer first. If this
                                # granule has no potentially clear pixels inside the country
                                # tile, avoid three expensive remote RGB COG reads entirely.
                                scl = warp_band(datasets["scl"][granule_index], transform, categorical=True)
                                clear = inside & ~np.isin(scl, HARD_INVALID_SCL)
                                if not clear.any():
                                    continue
                                preferred = ~np.isin(scl, FALLBACK_SCL)
                                red = warp_band(datasets["red"][granule_index], transform, categorical=False)
                                green = warp_band(datasets["green"][granule_index], transform, categorical=False)
                                blue = warp_band(datasets["blue"][granule_index], transform, categorical=False)
                                clear &= (red > 0) & (green > 0) & (blue > 0)
                                if not clear.any():
                                    continue
                                channels = []
                                for band, key in ((red, "red"), (green, "green"), (blue, "blue")):
                                    scale, offset = dataset_scale_offset(datasets[key][granule_index])
                                    channels.append(dn_to_reflectance(band, scale, offset))
                            except TileBuildError as error:
                                # A permanently unreadable remote object must not abort a national build:
                                # the median uses the other observations; the loss is reported.
                                skipped_reads.append({"tile": f"{zoom}/{x}/{y}", "scene": scene.get("id"), "error": str(error)[:300]})
                                print(f"Observation ignorée ({zoom}/{x}/{y}, {scene.get('id')}): {error}", flush=True)
                                continue
                            reflectance = np.stack(channels)
                            reflectance[:, ~clear] = np.nan
                            observations.append(reflectance)
                            preferred_masks.append(clear & preferred)
                    rgba = np.zeros((TILE_SIZE, TILE_SIZE, 4), dtype=np.uint8)
                    valid_before = np.zeros((TILE_SIZE, TILE_SIZE), dtype=bool)
                    if observations:
                        stack = np.stack(observations)
                        strict_stack = np.where(np.stack(preferred_masks)[:, None, :, :], stack, np.nan)
                        valid_before = ~np.isnan(stack[:, 0]).all(axis=0)
                        with warnings.catch_warnings():
                            warnings.simplefilter("ignore", RuntimeWarning)  # all-NaN pixels are masked below
                            median = np.nanmedian(strict_stack, axis=0)
                            # Pixels with no preferred observation fall back to the relaxed set (shadow/snow classes).
                            fallback = np.nanmedian(stack, axis=0)
                        median = np.where(np.isnan(median), fallback, median)
                        rgb = encode_true_color(np.nan_to_num(median))
                        for index in range(3):
                            rgba[:, :, index][valid_before] = rgb[index][valid_before]
                        rgba[:, :, 3][valid_before] = 255
                    clear_pixel_count += int(np.count_nonzero(valid_before))
                    if not valid_before.any():
                        target.unlink(missing_ok=True)
                        if resume:
                            _atomic_write_json(checkpoint, {
                                "input_sha256": tile_input_digest, "revision": revision,
                                "zoom": zoom, "x": x, "y": y,
                                "country_pixels": country_pixels, "clear_pixels": 0,
                                "written": False,
                            })
                        continue
                    target.parent.mkdir(parents=True, exist_ok=True)
                    temporary_tile = target.with_name(f".{target.name}.{os.getpid()}.tmp")
                    try:
                        Image.fromarray(rgba, mode="RGBA").save(
                            temporary_tile, format="WEBP", lossless=True, method=6
                        )
                        os.replace(temporary_tile, target)
                    finally:
                        temporary_tile.unlink(missing_ok=True)
                    clear_pixels = int(np.count_nonzero(valid_before))
                    zoom_written += 1
                    published_tiles += 1
                    if resume:
                        _atomic_write_json(checkpoint, {
                            "input_sha256": tile_input_digest, "revision": revision,
                            "zoom": zoom, "x": x, "y": y,
                            "country_pixels": country_pixels,
                            "clear_pixels": clear_pixels, "written": True,
                        })
                    if processed_tiles % 10 == 0:
                        print(f"Progression z{zoom}: {processed_tiles}/{total_candidates} candidates, {published_tiles} tuiles produites, {time.monotonic() - build_started:.1f}s", flush=True)
            coverage_percent = (clear_pixel_count / country_pixel_count * 100) if country_pixel_count else 0.0
            zoom_stats.append({
                "zoom": zoom, "candidate_tiles": candidate_count, "written_tiles": zoom_written,
                "country_pixels": country_pixel_count, "clear_pixels": clear_pixel_count,
                "clear_coverage_percent": round(coverage_percent, 4),
            })
            print(f"Zoom {zoom} terminé: {zoom_written} tuiles en {time.monotonic() - build_started:.1f}s", flush=True)

        report = {
            "schema_version": 1, "revision": revision, "area": "NE",
            "source": "Copernicus Sentinel-2 L2A",
            "attribution": "Contains modified Copernicus Sentinel data.",
            "tile_format": "XYZ WebP RGBA", "tile_size": TILE_SIZE, "reflectance_scale_dn": REFLECTANCE_MAX,
            "boa_offset_applied": "from COG scale/offset metadata", "true_color_gain": TRUE_COLOR_GAIN,
            "assembly": "per-pixel median of clear observations", "skipped_reads": skipped_reads[:200], "skipped_read_count": len(skipped_reads), "algorithm": ALGORITHM,
            "crs": WEB_MERCATOR, "min_zoom": min_zoom, "max_zoom": max_zoom,
            "scene_count": len(opened),
            "granule_count": sum(len(datasets["red"]) for _, datasets, _ in opened),
            "scenes": [{"id": scene.get("id"), "datetime": scene["datetime"],
                        "granule_count": len(datasets["red"])} for scene, datasets, _ in opened],
            "candidate_tiles": total_candidates, "published_tiles": published_tiles,
            "processing_seconds": round(time.monotonic() - build_started, 2),
            "zooms": zoom_stats,
            "tile_template": f"satellite/{revision}/{{z}}/{{x}}/{{y}}.webp",
            "limitations": [
                "Inputs must be GDAL-readable single-band GeoTIFFs; catalog discovery and acquisition are separate stages.",
                "The output is not uploaded to R2 and is not a current production revision.",
                "No tile is emitted unless it contains valid clear pixels inside the official Niger polygon."
            ],
        }
        return report
    finally:
        close_overview_cache()
        for _, datasets, _ in opened:
            for band_datasets in datasets.values():
                for dataset in band_datasets:
                    dataset.close()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--boundary", type=Path, default=Path("infra/satellite/niger-boundary.geojson"))
    parser.add_argument("--output-dir", type=Path, required=True)
    parser.add_argument("--revision", required=True)
    parser.add_argument("--min-zoom", type=int, default=6)
    parser.add_argument("--max-zoom", type=int, default=10)
    parser.add_argument("--max-candidate-tiles", type=int, default=50000)
    parser.add_argument("--resume", action="store_true",
                        help="Reprendre les tuiles déjà terminées et validées dans le même répertoire de sortie.")
    parser.add_argument("--only-tiles", help="Diagnostic : liste z/x/y séparée par des virgules ; les autres tuiles sont ignorées.")
    parser.add_argument("--refill-from", type=Path,
                        help="Répertoire d'une révision existante : ne reconstruire que les tuiles absentes ou avec des pixels vides dans le pays.")
    parser.add_argument("--shard", help="K/N : ne traiter que le bloc de colonnes K sur N (parallélisation).")
    parser.add_argument("--report", type=Path)
    args = parser.parse_args()
    shard = None
    if args.shard:
        shard = tuple(int(v) for v in args.shard.split("/"))
    only_tiles = None
    if args.only_tiles:
        only_tiles = {tuple(int(v) for v in item.strip().split("/")) for item in args.only_tiles.split(",")}
    try:
        report = build_tiles(args.manifest, args.boundary, args.output_dir, args.revision,
                             args.min_zoom, args.max_zoom, args.max_candidate_tiles,
                             resume=args.resume, only_tiles=only_tiles, shard=shard, refill_from=args.refill_from)
        if args.report:
            args.report.parent.mkdir(parents=True, exist_ok=True)
            args.report.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"{report['published_tiles']} tuile(s) WebP créées pour {args.revision}.")
        return 0
    except (TileBuildError, OSError, ValueError, KeyError, rasterio.errors.RasterioError) as error:
        print(f"Erreur de génération XYZ satellite : {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
