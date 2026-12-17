import importlib.util
import io
import json
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from unittest.mock import patch
from pathlib import Path

SCRIPT = Path(__file__).with_name("convert-osm-geojson-to-upk.py")
SPEC = importlib.util.spec_from_file_location("upk_osm_converter", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)

class ConverterTests(unittest.TestCase):
    def test_sensitive_displacement_sites_are_held_for_privacy_review(self):
        for tags in (
            {"amenity": "refugee_site", "tourism": "camp_site", "name": "Site test"},
            {"refugee": "yes", "tourism": "camp_site"},
            {"social_facility": "refugee_shelter", "amenity": "social_facility"},
        ):
            feature = {
                "type": "Feature",
                "properties": {"type": "node", "id": 987, "tags": tags},
                "geometry": {"type": "Point", "coordinates": [2.1, 13.5]},
            }
            record, reason = MODULE.make_record(feature, "2026-12-08")
            self.assertIsNone(record)
            self.assertEqual(reason, "lieu_sensible_revue_confidentialite")

    def test_category_mapping(self):
        self.assertEqual(MODULE.category_for({"amenity": "pharmacy"}), "pharmacie")
        self.assertEqual(MODULE.category_for({"shop": "supermarket"}), "commerce")
        self.assertEqual(MODULE.category_for({"amenity": "drinking_water"}), "point-eau")
        self.assertEqual(MODULE.category_for({"amenity": "water_point"}), "point-eau")
        self.assertEqual(MODULE.category_for({"amenity": "money_transfer"}), "transfert-argent")
        self.assertEqual(MODULE.category_for({"amenity": "health_post"}), "poste-sante")
        self.assertEqual(MODULE.category_for({"office": "ngo"}), "ong-association")
        self.assertEqual(MODULE.category_for({"office": "association"}), "ong-association")
        self.assertEqual(MODULE.category_for({"amenity": "parking"}), "parking")
        self.assertEqual(MODULE.category_for({"amenity": "toilets"}), "toilettes")
        self.assertEqual(MODULE.category_for({"tourism": "attraction"}), "tourisme")
        self.assertEqual(MODULE.category_for({"historic": "archaeological_site"}), "patrimoine")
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

    def test_unnamed_mapped_place_is_kept_with_explicit_placeholder(self):
        feature = {
            "type": "Feature",
            "properties": {"type": "node", "id": 126, "tags": {"amenity": "pharmacy"}},
            "geometry": {"type": "Point", "coordinates": [2.1, 13.5]},
        }
        record, reason = MODULE.make_record(feature, "2026-12-08")
        self.assertIsNone(reason)
        self.assertEqual(record["nom"], "Pharmacie sans nom")
        self.assertEqual(record["nom_normalise"], "pharmacie sans nom")
        self.assertTrue(record["nom_absent"])
        self.assertEqual(record["categorie_slug"], "pharmacie")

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

    def test_review_report_includes_mapping_diagnostics(self):
        features = [
            {
                "type": "Feature",
                "properties": {"@type": "node", "@id": "node/901", "tags": {"natural": "water", "name": "Lac Test"}},
                "geometry": {"type": "Point", "coordinates": [2.1, 13.5]},
            },
            {
                "type": "Feature",
                "properties": {"@type": "node", "@id": "node/902", "tags": {"amenity": "pharmacy"}},
                "geometry": {"type": "Point", "coordinates": [2.2, 13.6]},
            },
        ]
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "input.geojsonseq"
            output = root / "output"
            source.write_text(
                "".join("\x1e" + json.dumps(item, ensure_ascii=False) + "\n" for item in features),
                encoding="utf-8",
            )
            stdout = io.StringIO()
            with patch.object(sys, "argv", [
                str(SCRIPT), "--input", str(source), "--out", str(output), "--snapshot", "2026-12-08"
            ]), redirect_stdout(stdout):
                MODULE.main()
            report = json.loads((output / "review-report.json").read_text(encoding="utf-8"))
        self.assertEqual(report["unmapped_tag_counts_top_100"], {"natural=water": 1})
        self.assertEqual(report["unmapped_named_examples"][0]["name"], "Lac Test")
        self.assertEqual(report["unnamed_category_counts"], {"pharmacie": 1})

if __name__ == "__main__":
    unittest.main()
