#!/usr/bin/env python3
"""Quality gate for generated Sentinel-2 WebP tiles (beyond "the file exists").

A tile fails when its opaque pixels show implausible RGB values, large flat
areas, or row/column streaking. Thresholds are deliberately explicit so a
failing report says which defect was measured.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

MIN_MEAN_LUMA = 8.0      # below: unnaturally dark (open water such as Lake Chad is legitimately ~10-20)
MAX_MEAN_LUMA = 215.0    # below: not washed out / saturated
MAX_SATURATED_FRACTION = 0.02  # share of pixels clipped to white (all channels >= 250)
FLAT_STD = 0.1           # 8x8 blocks of (almost) identical pixels; natural smooth sand keeps >= 0.3
MAX_FLAT_BLOCK_FRACTION = 0.10
MAX_STREAK_RATIO = 3.0   # row-profile roughness vs column-profile roughness (and inverse)
MIN_OPAQUE_FOR_TEXTURE = 4096


def analyze_tile(rgba: np.ndarray) -> dict[str, Any]:
    alpha = rgba[:, :, 3] == 255
    opaque = int(alpha.sum())
    result: dict[str, Any] = {"opaque_pixels": opaque, "issues": []}
    if opaque == 0:
        result["issues"].append("no_opaque_pixel")
        return result
    rgb = rgba[:, :, :3].astype(np.float32)
    luma = rgb.mean(axis=2)
    values = luma[alpha]
    result["mean_luma"] = round(float(values.mean()), 2)
    result["saturated_fraction"] = round(float((rgba[:, :, :3][alpha] >= 250).all(axis=1).mean()), 4)
    if result["mean_luma"] < MIN_MEAN_LUMA:
        result["issues"].append("too_dark")
    if result["mean_luma"] > MAX_MEAN_LUMA:
        result["issues"].append("too_bright")
    if result["saturated_fraction"] > MAX_SATURATED_FRACTION:
        result["issues"].append("saturated")
    flat = total = 0
    height, width = alpha.shape
    for r in range(0, height - 7, 8):
        for c in range(0, width - 7, 8):
            if alpha[r:r + 8, c:c + 8].all():
                total += 1
                if luma[r:r + 8, c:c + 8].std() < FLAT_STD:
                    flat += 1
    result["flat_block_fraction"] = round(flat / total, 4) if total else None
    if total >= 16 and flat / total > MAX_FLAT_BLOCK_FRACTION:
        result["issues"].append("flat_areas")
    if opaque >= MIN_OPAQUE_FOR_TEXTURE:
        # Streaking: compare high-frequency energy along rows vs columns, using only pixel pairs whose
        # neighbourhood is fully valid (so a straight country border or a hole edge is not read as a streak).
        valid = alpha.copy()
        for shift in (1, 2):
            valid[shift:, :] &= alpha[:-shift, :]; valid[:-shift, :] &= alpha[shift:, :]
            valid[:, shift:] &= alpha[:, :-shift]; valid[:, :-shift] &= alpha[:, shift:]
        row_mask = valid[1:, :] & valid[:-1, :]
        col_mask = valid[:, 1:] & valid[:, :-1]
        if row_mask.sum() > 4096 and col_mask.sum() > 4096:
            row_rough = np.abs(np.diff(luma, axis=0))[row_mask].mean()
            col_rough = np.abs(np.diff(luma, axis=1))[col_mask].mean()
            lo, hi = sorted((float(row_rough), float(col_rough)))
            ratio = hi / lo if lo > 1e-6 else float("inf")
            result["streak_ratio"] = round(ratio, 3) if ratio != float("inf") else None
            if ratio > MAX_STREAK_RATIO:
                result["issues"].append("streaks")
    return result


def validate_directory(root: Path) -> dict[str, Any]:
    tiles = sorted(root.rglob("*.webp"))
    report = {"tile_count": len(tiles), "failed": [], "tiles": {}}
    for path in tiles:
        with Image.open(path) as image:
            if image.size != (256, 256):
                report["failed"].append(str(path.relative_to(root)))
                report["tiles"][str(path.relative_to(root))] = {"issues": ["bad_size"]}
                continue
            analysis = analyze_tile(np.asarray(image.convert("RGBA")))
        key = str(path.relative_to(root))
        report["tiles"][key] = analysis
        if analysis["issues"]:
            report["failed"].append(key)
    return report


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tiles", type=Path, required=True)
    parser.add_argument("--report", type=Path)
    args = parser.parse_args()
    report = validate_directory(args.tiles)
    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(f"{report['tile_count']} tuile(s) analysée(s), {len(report['failed'])} en échec.")
    for name in report["failed"][:20]:
        print(f"  {name}: {report['tiles'][name]['issues']}", file=sys.stderr)
    return 1 if report["failed"] or not report["tile_count"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
