import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).with_name("reconcile-hot-layer-with-upk-candidates.py")
SPEC = importlib.util.spec_from_file_location("hot_reconcile", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class HotReconciliationTests(unittest.TestCase):
    def test_identity_variants(self):
        self.assertEqual(MODULE.feature_identity({"properties": {"@id": "way/123"}}), ("way", "123"))
        self.assertEqual(MODULE.feature_identity({"properties": {"osm_type": "node", "osm_id": 456}}), ("node", "456"))
        self.assertEqual(MODULE.feature_identity({"properties": {"type": "relation", "id": "789"}}), ("relation", "789"))

    def test_rejects_missing_or_invalid_identity(self):
        self.assertIsNone(MODULE.feature_identity({"properties": {"name": "No ID"}}))
        self.assertIsNone(MODULE.identity_from_values("area", "123"))

    def test_feature_collection_and_geojson_sequence(self):
        feature = {"type": "Feature", "properties": {"@id": "node/123"}, "geometry": None}
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            collection = root / "collection.geojson"
            collection.write_text(json.dumps({"type": "FeatureCollection", "features": [feature]}), encoding="utf-8")
            self.assertEqual(list(MODULE.iter_features(collection)), [feature])
            sequence = root / "sequence.geojsons"
            sequence.write_text("\x1e" + json.dumps(feature) + "\n", encoding="utf-8")
            self.assertEqual(list(MODULE.iter_features(sequence)), [feature])


if __name__ == "__main__":
    unittest.main()
