import json
import tempfile
import unittest
from pathlib import Path

import numpy as np
import rasterio
from rasterio.transform import from_origin

from infra.satellite.compose_aligned import ComposeError, compose


def boundary_document():
    return {"type": "FeatureCollection", "features": [{
        "type": "Feature",
        "properties": {"country_code": "NE", "level": "ADM0"},
        "geometry": {"type": "Polygon", "coordinates": [[
            [0, 0], [1, 0], [1, 1], [0, 1], [0, 0]
        ]]},
    }]}


class AlignedCompositeTests(unittest.TestCase):
    def _write_band(self, path, values, transform=None):
        array = np.asarray(values, dtype=np.uint16)
        with rasterio.open(
            path, "w", driver="GTiff", width=array.shape[1], height=array.shape[0],
            count=1, dtype="uint16", crs="EPSG:4326",
            transform=transform or from_origin(0, 1, 0.25, 0.25),
        ) as dataset:
            dataset.write(array, 1)

    def _scene(self, root, scene_id, date, reflectance, scl):
        assets = {}
        for band in ("red", "green", "blue"):
            path = root / f"{scene_id}-{band}.tif"
            self._write_band(path, reflectance)
            assets[band] = str(path)
        path = root / f"{scene_id}-scl.tif"
        self._write_band(path, scl)
        assets["scl"] = str(path)
        return {"id": scene_id, "datetime": date, "assets": assets}

    def test_cloudy_new_scene_does_not_erase_previous_clear_pixels(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            boundary = root / "boundary.geojson"
            boundary.write_text(json.dumps(boundary_document()), encoding="utf-8")
            old = self._scene(
                root, "old", "2026-01-01T00:00:00Z",
                [[1000, 1000], [1000, 1000]], [[4, 4], [4, 4]],
            )
            new = self._scene(
                root, "new", "2026-01-02T00:00:00Z",
                [[2500, 2500], [2500, 2500]], [[9, 9], [9, 9]],
            )
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"scenes": [new, old]}), encoding="utf-8")
            output = root / "composite.tif"

            report = compose(manifest, boundary, output)

            self.assertEqual(report["valid_pixel_count"], 4)
            with rasterio.open(output) as dataset:
                self.assertTrue(np.all(dataset.read(1) == dataset.read(2)))
                self.assertTrue(np.all(dataset.read(4) == 255))
                self.assertEqual(dataset.count, 4)

    def test_newer_clear_scene_replaces_older_clear_pixels(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            boundary = root / "boundary.geojson"
            boundary.write_text(json.dumps(boundary_document()), encoding="utf-8")
            old = self._scene(
                root, "old", "2026-01-01T00:00:00Z",
                [[1000, 1000], [1000, 1000]], [[4, 4], [4, 4]],
            )
            new = self._scene(
                root, "new", "2026-01-02T00:00:00Z",
                [[2000, 2000], [2000, 2000]], [[4, 4], [4, 4]],
            )
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"scenes": [old, new]}), encoding="utf-8")
            output = root / "composite.tif"

            report = compose(manifest, boundary, output)
            self.assertEqual(report["reflectance_scale_dn"], 10000.0)

            with rasterio.open(output) as dataset:
                self.assertTrue(np.all(dataset.read(1) > 50))
                self.assertTrue(np.all(dataset.read(4) == 255))

    def test_rejects_scene_bands_with_different_grids(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            boundary = root / "boundary.geojson"
            boundary.write_text(json.dumps(boundary_document()), encoding="utf-8")
            scene = self._scene(
                root, "bad", "2026-01-01T00:00:00Z",
                [[1000, 1000], [1000, 1000]], [[4, 4], [4, 4]],
            )
            misaligned = root / "misaligned.tif"
            self._write_band(misaligned, [[1000, 1000], [1000, 1000]], from_origin(0.1, 1, 0.25, 0.25))
            scene["assets"]["blue"] = str(misaligned)
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"scenes": [scene]}), encoding="utf-8")

            with self.assertRaises(ComposeError):
                compose(manifest, boundary, root / "out.tif")


if __name__ == "__main__":
    unittest.main()
