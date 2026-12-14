import json
import unittest
from pathlib import Path


BOUNDARY_PATH = Path(__file__).with_name("niger-boundary.geojson")


class NigerBoundaryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.collection = json.loads(BOUNDARY_PATH.read_text(encoding="utf-8"))
        cls.features = cls.collection["features"]

    def test_boundary_is_the_single_niger_adm0_polygon(self):
        self.assertEqual(self.collection["type"], "FeatureCollection")
        self.assertEqual(len(self.features), 1)
        feature = self.features[0]
        self.assertEqual(feature["id"], "ne-adm0-ne")
        self.assertEqual(feature["properties"]["country_code"], "NE")
        self.assertEqual(feature["properties"]["level"], "ADM0")
        self.assertEqual(feature["geometry"]["type"], "Polygon")

    def test_boundary_has_closed_official_ring_and_expected_provenance(self):
        feature = self.features[0]
        ring = feature["geometry"]["coordinates"][0]
        self.assertEqual(len(ring), 808)
        self.assertEqual(ring[0], ring[-1])
        self.assertEqual(feature["properties"]["source"], "COD-AB IGNN")
        self.assertEqual(feature["properties"]["licence"], "CC BY-IGO")
        self.assertEqual(feature["properties"]["dataset_version"], "2023-07-20-v02")

    def test_all_boundary_coordinates_are_inside_niger_extent(self):
        ring = self.features[0]["geometry"]["coordinates"][0]
        longitudes = [point[0] for point in ring]
        latitudes = [point[1] for point in ring]
        self.assertGreaterEqual(min(longitudes), 0.16)
        self.assertLessEqual(max(longitudes), 16.01)
        self.assertGreaterEqual(min(latitudes), 11.69)
        self.assertLessEqual(max(latitudes), 23.53)


if __name__ == "__main__":
    unittest.main()
