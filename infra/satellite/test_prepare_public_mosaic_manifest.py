import json
import tempfile
import unittest
from pathlib import Path

from infra.satellite.prepare_public_mosaic_manifest import MosaicManifestError, prepare_mosaic_manifest


def scene(scene_id, tile, date):
    assets = {
        band: {
            "bucket": "e84-earth-search-sentinel-data",
            "key": f"{scene_id}/{band}.tif",
            "region": "us-west-2",
        }
        for band in ("red", "green", "blue", "scl")
    }
    return {
        "id": scene_id, "mgrs_tile": tile, "datetime": date,
        "cloud_cover_percent": 12.0, "assets": assets,
    }


class PublicMosaicManifestTests(unittest.TestCase):
    def test_selects_recent_scenes_round_robin_across_mgrs_tiles(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            discovery = root / "discovery.json"
            output = root / "mosaic.json"
            scenes = [
                scene("S2C_T32PNV_20261214T095039_L2A", "T32PNV", "2026-12-14T00:00:00Z"),
                scene("S2C_T32PNV_20261209T095039_L2A", "T32PNV", "2026-12-09T00:00:00Z"),
                scene("S2C_T32PNV_20261204T095039_L2A", "T32PNV", "2026-12-04T00:00:00Z"),
                scene("S2C_T32PMV_20261214T095039_L2A", "T32PMV", "2026-12-14T01:00:00Z"),
                scene("S2C_T32PMV_20261209T095039_L2A", "T32PMV", "2026-12-09T01:00:00Z"),
            ]
            discovery.write_text(json.dumps({"scenes": scenes}))
            result = prepare_mosaic_manifest(discovery, output, max_per_tile=2, max_total_scenes=3)
            self.assertEqual(result["selection"]["scene_count"], 3)
            self.assertEqual(result["selection"]["mgrs_tile_count"], 2)
            self.assertEqual(set(result["selection"]["scenes_per_tile"]), {"T32PNV", "T32PMV"})
            self.assertTrue(result["scenes"][0]["assets"]["red"].startswith("/vsis3/"))
            self.assertTrue(output.exists())

    def test_balances_limited_selection_across_utm_zone_and_latitude_band(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            discovery = root / "discovery.json"
            output = root / "mosaic.json"
            scenes = [
                scene("S2C_T31PAA_20261214T095039_L2A", "T31PAA", "2026-12-14T00:00:00Z"),
                scene("S2C_T31PAB_20261214T095039_L2A", "T31PAB", "2026-12-14T00:01:00Z"),
                scene("S2C_T31PAC_20261214T095039_L2A", "T31PAC", "2026-12-14T00:02:00Z"),
                scene("S2C_T31QAA_20261214T095039_L2A", "T31QAA", "2026-12-14T00:03:00Z"),
                scene("S2C_T32PAA_20261214T095039_L2A", "T32PAA", "2026-12-14T00:04:00Z"),
            ]
            discovery.write_text(json.dumps({"scenes": scenes}))
            result = prepare_mosaic_manifest(discovery, output, max_per_tile=1, max_total_scenes=3)
            selected_tiles = {item["mgrs_tile"] for item in result["scenes"]}
            self.assertEqual(selected_tiles, {"T31PAA", "T31QAA", "T32PAA"})

    def test_rejects_mixed_s3_regions(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            discovery = root / "discovery.json"
            output = root / "mosaic.json"
            first = scene("S2C_T32PNV_20261214T095039_L2A", "T32PNV", "2026-12-14T00:00:00Z")
            second = scene("S2C_T32PMV_20261214T095039_L2A", "T32PMV", "2026-12-14T01:00:00Z")
            second["assets"]["red"]["bucket"] = "sentinel-s2-l2a"
            second["assets"]["red"]["region"] = "eu-central-1"
            discovery.write_text(json.dumps({"scenes": [first, second]}))
            with self.assertRaises(MosaicManifestError):
                prepare_mosaic_manifest(discovery, output)


if __name__ == "__main__":
    unittest.main()
