import json
import tempfile
import unittest
from pathlib import Path

from infra.satellite.prepare_public_xyz_manifest import ManifestError, prepare_manifest


class PublicXyzManifestTests(unittest.TestCase):
    def test_prepares_anonymous_vsi_paths_only_for_verified_scene(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            discovery = root / "discovery.json"
            inspection = root / "inspection.json"
            output = root / "remote.json"
            assets = {
                name: {"bucket": "e84-earth-search-sentinel-data", "key": f"scene/{name}.tif", "region": "us-west-2"}
                for name in ("blue", "green", "red", "scl")
            }
            discovery.write_text(json.dumps({"scenes": [{
                "id": "scene-verified", "datetime": "2026-12-14T00:00:00Z", "assets": assets
            }]}))
            inspection.write_text(json.dumps({
                "result": "anonymous_cog_in_country_window_reads_verified",
                "scene_id": "scene-verified",
            }))
            result = prepare_manifest(discovery, inspection, output)
            self.assertEqual(result["scenes"][0]["assets"]["red"], "/vsis3/e84-earth-search-sentinel-data/scene/red.tif")
            self.assertTrue(output.exists())

    def test_rejects_unverified_inspection(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            discovery = root / "discovery.json"
            inspection = root / "inspection.json"
            output = root / "remote.json"
            discovery.write_text(json.dumps({"scenes": []}))
            inspection.write_text(json.dumps({"result": "failed"}))
            with self.assertRaises(ManifestError):
                prepare_manifest(discovery, inspection, output)


if __name__ == "__main__":
    unittest.main()
