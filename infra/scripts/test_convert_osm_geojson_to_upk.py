import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).with_name("convert-osm-geojson-to-upk.py")
SPEC = importlib.util.spec_from_file_location("upk_osm_converter", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)

class ConverterTests(unittest.TestCase):
    def test_category_mapping(self):
        self.assertEqual(MODULE.category_for({"amenity": "pharmacy"}), "pharmacie")
        self.assertEqual(MODULE.category_for({"shop": "supermarket"}), "commerce")
        self.assertIsNone(MODULE.category_for({"natural": "water"}))

    def test_streaming_geojson_sequence(self):
        feature = {
            "type": "Feature",
            "properties": {"@type": "node", "@id": "node/125", "amenity": "pharmacy", "name": "Pharmacie séquence"},
            "geometry": {"type": "Point", "coordinates": [2.1, 13.5]},
        }
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "sample.geojsonseq"
            path.write_text("\x1e" + json.dumps(feature, ensure_ascii=False) + "\n", encoding="utf-8")
            items = list(MODULE.iter_features(path))
        self.assertEqual(len(items), 1)
        record, reason = MODULE.make_record(items[0], "2026-12-08")
        self.assertIsNone(reason)
        self.assertEqual(record["osm_id"], "125")
        self.assertEqual(record["osm_type"], "node")

    def test_normalize_preserves_letters_after_removing_accents(self):
        self.assertEqual(MODULE.normalize("Hôtel Ténéré – École d'Afrique"), "hotel tenere ecole d afrique")
    def test_polygon_centroid(self):
        point = MODULE.polygon_centroid([[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]])
        self.assertAlmostEqual(point[0], 1.0)
        self.assertAlmostEqual(point[1], 1.0)

    def test_record_has_no_guessed_admin_ids(self):
        feature = {
            "type": "Feature",
            "properties": {"type": "node", "id": 123, "tags": {"amenity": "pharmacy", "name": "Pharmacie test"}},
            "geometry": {"type": "Point", "coordinates": [2.1, 13.5]},
        }
        record, reason = MODULE.make_record(feature, "2026-12-08")
        self.assertIsNone(reason)
        self.assertEqual(record["pays"], "NE")
        self.assertIsNone(record["region_id"])
        self.assertTrue(record["needs_admin_mapping"])
        self.assertEqual(record["statut_publication"], "en_attente")

    def test_rejects_out_of_niger_guard_box(self):
        feature = {
            "type": "Feature",
            "properties": {"type": "node", "id": 124, "tags": {"amenity": "pharmacy", "name": "Outside"}},
            "geometry": {"type": "Point", "coordinates": [30, 30]},
        }
        record, reason = MODULE.make_record(feature, "2026-12-08")
        self.assertIsNone(record)
        self.assertEqual(reason, "hors_zone_de_controle_niger")

if __name__ == "__main__":
    unittest.main()
