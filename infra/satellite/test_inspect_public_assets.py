import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np
from affine import Affine

from infra.satellite.inspect_public_assets import inspect_manifest


class FakeDataset:
    count = 1
    crs = "EPSG:32632"
    width = 10980
    height = 10980
    dtypes = ("uint16",)
    nodata = 0
    transform = Affine(10, 0, 399960, 0, -10, 1500000)
    bounds = type("Bounds", (), {"left": 399960, "bottom": 1390200, "right": 509760, "top": 1500000})()
    block_shapes = [(512, 512)]

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return None

    def __iter__(self):
        return iter((self.left, self.bottom, self.right, self.top))

    def index(self, x, y):
        return (5000, 5000)

    def tags(self, ns=None):
        return {"LAYOUT": "COG"}

    def read(self, *args, **kwargs):
        return np.ma.array(
            np.full((256, 256), 1200, dtype=np.uint16),
            mask=np.zeros((256, 256), dtype=bool),
        )


class PublicRasterInspectionTests(unittest.TestCase):
    @patch("infra.satellite.inspect_public_assets.geometry_mask")
    @patch("infra.satellite.inspect_public_assets.transform_geom", side_effect=lambda src, dst, geom: geom)
    @patch("infra.satellite.inspect_public_assets.rasterio.open")
    @patch("infra.satellite.inspect_public_assets.rasterio.Env")
    def test_inspects_four_public_cogs_with_valid_pixels_inside_niger(
        self, env, open_raster, transform, mask
    ):
        mask.side_effect = lambda geometries, out_shape, **kwargs: np.ones(out_shape, dtype=bool)
        open_raster.return_value = FakeDataset()
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            boundary = root / "boundary.geojson"
            manifest = root / "manifest.json"
            output = root / "report.json"
            boundary.write_text(json.dumps({"features": [{
                "properties": {"country_code": "NE", "level": "ADM0"},
                "geometry": {"type": "Polygon", "coordinates": [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]]},
            }]}))
            assets = {
                name: {"bucket": "sentinel-cogs", "key": f"scene/{name}.tif", "region": "us-west-2"}
                for name in ("blue", "green", "red", "scl")
            }
            manifest.write_text(json.dumps({"source": "test", "scenes": [{
                "id": "scene-1", "datetime": "2026-12-14T00:00:00Z",
                "collection": "sentinel-2-c1-l2a", "assets": assets
            }]}))
            report = inspect_manifest(manifest, boundary, output)
            self.assertEqual(report["result"], "anonymous_cog_in_country_window_reads_verified")
            self.assertEqual([a["band"] for a in report["assets"]], ["blue", "green", "red", "scl"])
            self.assertTrue(all(a["sample_valid_pixels_inside_niger"] > 0 for a in report["assets"]))
            self.assertTrue(all(a["is_cloud_optimized_geotiff"] for a in report["assets"]))
            self.assertTrue(output.exists())
            self.assertEqual(open_raster.call_count, 4)


if __name__ == "__main__":
    unittest.main()
