#!/usr/bin/env python3
"""Merge shard reports of a sharded satellite build: coverage, sizes, failures, previews."""
from __future__ import annotations

import argparse
import base64
import io
import json
from collections import defaultdict
from pathlib import Path
from typing import Any

from PIL import Image


def merge_reports(root: Path) -> dict[int, dict[str, int]]:
    zooms: dict[int, dict[str, int]] = defaultdict(lambda: {"candidate_tiles": 0, "written_tiles": 0, "country_pixels": 0, "clear_pixels": 0})
    for report_path in sorted(root.rglob("report-*.json")):
        report = json.loads(report_path.read_text(encoding="utf-8"))
        for item in report.get("zooms", []):
            target = zooms[int(item["zoom"])]
            for key in target:
                target[key] += int(item.get(key, 0))
    return zooms


def tile_sizes(tiles_root: Path) -> dict[int, dict[str, int]]:
    sizes: dict[int, dict[str, int]] = defaultdict(lambda: {"count": 0, "bytes": 0})
    for path in tiles_root.rglob("*.webp"):
        zoom = int(path.relative_to(tiles_root).parts[0])
        sizes[zoom]["count"] += 1
        sizes[zoom]["bytes"] += path.stat().st_size
    return sizes


def preview(tiles_root: Path, zoom: int, max_side: int = 1100) -> Image.Image | None:
    tiles = [(int(p.parent.name), int(p.stem), p) for p in (tiles_root / str(zoom)).glob("*/*.webp")]
    if not tiles:
        return None
    xs = [t[0] for t in tiles]
    ys = [t[1] for t in tiles]
    width, height = max(xs) - min(xs) + 1, max(ys) - min(ys) + 1
    size = max(4, min(96, max_side // max(width, height)))
    sheet = Image.new("RGB", (width * size, height * size), (255, 0, 255))
    for x, y, path in tiles:
        with Image.open(path) as image:
            small = image.convert("RGBA").resize((size, size), Image.BILINEAR)
        background = Image.new("RGBA", small.size, (255, 0, 255, 255))
        background.alpha_composite(small)
        sheet.paste(background.convert("RGB"), ((x - min(xs)) * size, (y - min(ys)) * size))
    return sheet


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, required=True)
    parser.add_argument("--revision", required=True)
    parser.add_argument("--validation", type=Path)
    parser.add_argument("--print-previews", action="store_true")
    args = parser.parse_args()
    tiles_root = args.root / "satellite" / args.revision
    zooms = merge_reports(args.root)
    sizes = tile_sizes(tiles_root)
    summary: dict[str, Any] = {"revision": args.revision, "zooms": {}}
    for zoom in sorted(set(zooms) | set(sizes)):
        z = zooms.get(zoom, {})
        country, clear = z.get("country_pixels", 0), z.get("clear_pixels", 0)
        summary["zooms"][zoom] = {
            **z, "clear_coverage_percent": round(100 * clear / country, 3) if country else None,
            "files": sizes.get(zoom, {}).get("count", 0), "bytes": sizes.get(zoom, {}).get("bytes", 0),
        }
    if args.validation and args.validation.exists():
        validation = json.loads(args.validation.read_text(encoding="utf-8"))
        summary["validation"] = {"tile_count": validation["tile_count"], "failed": validation["failed"][:50],
                                 "failed_count": len(validation["failed"]),
                                 "failed_issues": {k: validation["tiles"][k]["issues"] for k in validation["failed"][:50]}}
    summary["total_bytes"] = sum(v["bytes"] for v in sizes.values())
    print("===SUMMARY-BEGIN===")
    print(json.dumps(summary, indent=1))
    print("===SUMMARY-END===")
    if args.print_previews:
        for zoom in sorted(sizes):
            image = preview(tiles_root, zoom)
            if image is None:
                continue
            buffer = io.BytesIO()
            image.save(buffer, format="JPEG", quality=82)
            data = base64.b64encode(buffer.getvalue()).decode()
            print(f"===IMG-BEGIN mosaic-z{zoom}.jpg===")
            for i in range(0, len(data), 4000):
                print(data[i:i + 4000])
            print("===IMG-END===")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
