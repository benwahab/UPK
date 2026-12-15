import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from infra.satellite.inspect_public_assets import inspect_manifest


class FakeDataset:
    count = 1
    crs = "EPSG:32632"
    width = 10980
    height = 10980
    dtypes = ("uint16",)
    nodata = 0
    transform = (10, 0, 500000, 0, -10, 1200000, 0, 0, 1)
    bounds = (500000, 1090200, 609800, 1200000)
    block_shapes = [(512, 512)]

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return None

    def tags(self, ns=None):
        return {"LAYOUT": "COG"}

    def read(self, *args, **kwargs):
        import numpy as np
        return np.ma.array([[100, 200], [300, 400]], mask=[[False, False], [False, True]])


class PublicRasterInspectionTests(unittest.TestCase):
    @patch("infra.satellite.inspect_public_assets.rasterio.open")
    @patch("infra.satellite.inspect_public_assets.rasterio.Env")
    def test_inspects_all_four_bands_without_downloading_scene(self, env, open_raster):
        open_raster.return_value = FakeDataset()
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            manifest = root / "manifest.json"
            output = root / "report.json"
            assets = {
                name: {"bucket": "sentinel-cogs", "key": f"scene/{name}.tif", "region": "us-west-2"}
                for name in ("blue", "green", "red", "scl")
            }
            manifest.write_text(json.dumps({"source": "test", "scenes": [{
                "id": "scene-1", "datetime": "2026-12-14T00:00:00Z", "assets": assets
            }]}))
            report = inspect_manifest(manifest, output)
            self.assertEqual(report["result"], "anonymous_geotiff_window_reads_verified")
            self.assertEqual([a["band"] for a in report["assets"]], ["blue", "green", "red", "scl"])
            self.assertTrue(output.exists())
            self.assertEqual(open_raster.call_count, 4)


if __name__ == "__main__":
    unittest.main()
