import json
import tempfile
import unittest
from pathlib import Path

import numpy as np
import rasterio
from PIL import Image
from rasterio.transform import from_bounds

from infra.satellite.build_xyz_tiles import WEB_LIMIT, TileBuildError, build_tiles


def boundary_document():
    return {"type": "FeatureCollection", "features": [{
        "type": "Feature",
        "properties": {"country_code": "NE", "level": "ADM0"},
        "geometry": {"type": "Polygon", "coordinates": [[
            [-10, -10], [10, -10], [10, 10], [-10, 10], [-10, -10]
        ]]},
    }]}


class XYZTileBuilderTests(unittest.TestCase):
    def _write_band(self, path, values):
        with rasterio.open(
            path, "w", driver="GTiff", width=256, height=256, count=1,
            dtype="uint16", crs="EPSG:3857",
            transform=from_bounds(-WEB_LIMIT, -WEB_LIMIT, WEB_LIMIT, WEB_LIMIT, 256, 256),
        ) as dataset:
            dataset.write(np.full((256, 256), values, dtype=np.uint16), 1)

    def _scene(self, root, scene_id, date, scl_value):
        assets = {}
        for band in ("red", "green", "blue"):
            path = root / f"{scene_id}-{band}.tif"
            self._write_band(path, 1000)
            assets[band] = str(path)
        path = root / f"{scene_id}-scl.tif"
        self._write_band(path, scl_value)
        assets["scl"] = str(path)
        return {"id": scene_id, "datetime": date, "assets": assets}

    def test_builds_webp_tiles_and_masks_outside_polygon(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            boundary = root / "boundary.geojson"
            boundary.write_text(json.dumps(boundary_document()), encoding="utf-8")
            scene = self._scene(root, "clear", "2026-01-01T00:00:00Z", 4)
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"scenes": [scene]}), encoding="utf-8")

            report = build_tiles(manifest, boundary, root / "out", "test-revision", 2, 2, 10)

            self.assertGreater(report["published_tiles"], 0)
            files = list((root / "out" / "satellite" / "test-revision").rglob("*.webp"))
            self.assertEqual(len(files), report["published_tiles"])
            with Image.open(files[0]) as tile:
                self.assertEqual(tile.format, "WEBP")
                self.assertEqual(tile.mode, "RGBA")
                alpha = np.asarray(tile)[:, :, 3]
                self.assertTrue(np.any(alpha == 255))
                self.assertTrue(np.any(alpha == 0))

    def test_newer_cloudy_scene_does_not_remove_clear_coverage(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            boundary = root / "boundary.geojson"
            boundary.write_text(json.dumps(boundary_document()), encoding="utf-8")
            old = self._scene(root, "old", "2026-01-01T00:00:00Z", 4)
            new = self._scene(root, "new", "2026-01-02T00:00:00Z", 9)
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"scenes": [new, old]}), encoding="utf-8")

            report = build_tiles(manifest, boundary, root / "out", "cloud-test", 2, 2, 10)

            self.assertGreater(report["published_tiles"], 0)

    def test_supports_multiple_granules_for_one_acquisition(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            boundary = root / "boundary.geojson"
            boundary.write_text(json.dumps(boundary_document()), encoding="utf-8")
            scene = self._scene(root, "multi", "2026-01-01T00:00:00Z", 4)
            second = self._scene(root, "multi-adjacent", "2026-01-01T00:00:00Z", 4)
            for band in ("red", "green", "blue", "scl"):
                scene["assets"][band] = [scene["assets"][band], second["assets"][band]]
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"scenes": [scene]}), encoding="utf-8")

            report = build_tiles(manifest, boundary, root / "out", "multi-granule", 2, 2, 10)

            self.assertEqual(report["scene_count"], 1)
            self.assertEqual(report["granule_count"], 2)
            self.assertEqual(report["scenes"][0]["granule_count"], 2)
            self.assertGreater(report["published_tiles"], 0)

    def test_rejects_different_granule_counts_between_bands(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            boundary = root / "boundary.geojson"
            boundary.write_text(json.dumps(boundary_document()), encoding="utf-8")
            scene = self._scene(root, "bad-count", "2026-01-01T00:00:00Z", 4)
            scene["assets"]["red"] = [scene["assets"]["red"], scene["assets"]["red"]]
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"scenes": [scene]}), encoding="utf-8")

            with self.assertRaises(TileBuildError):
                build_tiles(manifest, boundary, root / "out", "bad-count", 2, 2, 10)

    def test_candidate_tile_limit_stops_excessive_work(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            boundary = root / "boundary.geojson"
            boundary.write_text(json.dumps(boundary_document()), encoding="utf-8")
            scene = self._scene(root, "clear", "2026-01-01T00:00:00Z", 4)
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"scenes": [scene]}), encoding="utf-8")

            with self.assertRaises(TileBuildError):
                build_tiles(manifest, boundary, root / "out", "limited", 2, 2, 1)


if __name__ == "__main__":
    unittest.main()
