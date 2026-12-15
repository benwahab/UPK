import datetime as dt
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from infra.satellite import discover_scenes


def polygon_feature():
    return {"type": "FeatureCollection", "features": [{
        "type": "Feature", "properties": {"country_code": "NE", "level": "ADM0"},
        "geometry": {"type": "Polygon", "coordinates": [[[0, 0], [1, 0], [1, 1], [0, 0]]]},
    }]}


def scene(scene_id="scene-1", collection="sentinel-2-l2a", cloud=12):
    return {
        "type": "Feature", "id": scene_id, "collection": collection,
        "properties": {"datetime": "2026-12-01T10:00:00Z", "eo:cloud_cover": cloud, "platform": "sentinel-2a"},
        "assets": {
            "B02_10m": {"href": "s3://eodata/Sentinel-2/MSI/L2A/2026/12/01/blue.jp2"},
            "B03_10m": {"href": "s3://eodata/Sentinel-2/MSI/L2A/2026/12/01/green.jp2"},
            "B04_10m": {"href": "s3://eodata/Sentinel-2/MSI/L2A/2026/12/01/red.jp2"},
            "SCL_20m": {"href": "s3://eodata/Sentinel-2/MSI/L2A/2026/12/01/scl.jp2"},
        },
        "links": [{"rel": "self", "href": "https://stac.dataspace.copernicus.eu/v1/collections/sentinel-2-l2a/items/scene-1"}],
    }


class NigerSceneDiscoveryTests(unittest.TestCase):
    def test_loads_only_closed_niger_adm0_polygon(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "boundary.geojson"
            path.write_text(json.dumps(polygon_feature()), encoding="utf-8")
            self.assertEqual(discover_scenes.load_niger_geometry(path)["type"], "Polygon")

    def test_rejects_non_niger_boundary(self):
        data = polygon_feature()
        data["features"][0]["properties"]["country_code"] = "NG"
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "boundary.geojson"
            path.write_text(json.dumps(data), encoding="utf-8")
            with self.assertRaises(discover_scenes.CatalogError):
                discover_scenes.load_niger_geometry(path)

    def test_rejects_unclosed_boundary_ring(self):
        data = polygon_feature()
        data["features"][0]["geometry"]["coordinates"][0][-1] = [0.5, 0.5]
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "boundary.geojson"
            path.write_text(json.dumps(data), encoding="utf-8")
            with self.assertRaises(discover_scenes.CatalogError):
                discover_scenes.load_niger_geometry(path)

    def test_accepts_official_copernicus_s3_asset_paths(self):
        normalized = discover_scenes.normalize_item(scene())
        self.assertEqual(normalized["assets"]["blue"], "s3://eodata/Sentinel-2/MSI/L2A/2026/12/01/blue.jp2")
        self.assertEqual(normalized["assets"]["scl"], "s3://eodata/Sentinel-2/MSI/L2A/2026/12/01/scl.jp2")
        self.assertEqual(normalized["cloud_cover_percent"], 12)

    def test_accepts_resolution_specific_band_aliases(self):
        normalized = discover_scenes.normalize_item(scene())
        self.assertEqual(normalized["assets"]["green"], "s3://eodata/Sentinel-2/MSI/L2A/2026/12/01/green.jp2")

    def test_preserves_asset_format_and_grid_metadata(self):
        item = scene()
        item["assets"]["B02_10m"].update({
            "type": "image/jp2", "roles": ["data"],
            "title": "Blue band", "eo:bands": [{"name": "B02"}],
            "proj:epsg": 32631, "proj:shape": [10980, 10980],
            "file:size": 250000000,
        })
        normalized = discover_scenes.normalize_item(item)
        metadata = normalized["asset_metadata"]["blue"]
        self.assertEqual(metadata["stac_asset_key"], "B02_10m")
        self.assertEqual(metadata["type"], "image/jp2")
        self.assertEqual(metadata["proj:epsg"], 32631)
        self.assertEqual(metadata["proj:shape"], [10980, 10980])
        self.assertEqual(metadata["file:size"], 250000000)

    def test_rejects_external_or_unsafe_asset_urls(self):
        for href in (
            "https://example.com/asset.tif",
            "https://dataspace.copernicus.eu.attacker.test/asset.tif",
            "s3://attacker/Sentinel-2/asset.jp2",
            "s3://eodata/other-product/asset.jp2",
            "file:///etc/passwd",
            "http://eodata.dataspace.copernicus.eu/asset.tif",
        ):
            item = scene()
            item["assets"]["B02_10m"]["href"] = href
            with self.subTest(href=href), self.assertRaises(discover_scenes.CatalogError):
                discover_scenes.normalize_item(item)

    def test_rejects_wrong_collection_or_missing_scl(self):
        self.assertIsNone(discover_scenes.normalize_item(scene(collection="other")))
        incomplete = scene()
        del incomplete["assets"]["SCL_20m"]
        self.assertIsNone(discover_scenes.normalize_item(incomplete))

    @patch("infra.satellite.discover_scenes._request_json")
    def test_search_uses_exact_intersects_and_filters_cloudy_scenes(self, request):
        request.return_value = {"features": [scene("clear", cloud=20), scene("cloudy", cloud=95)], "links": []}
        geometry = polygon_feature()["features"][0]["geometry"]
        start = dt.datetime(2026, 11, 1, tzinfo=dt.timezone.utc)
        end = dt.datetime(2026, 12, 1, tzinfo=dt.timezone.utc)
        found = discover_scenes.search_scenes(geometry, start, end, 80, 100)
        self.assertEqual([item["id"] for item in found], ["clear"])
        payload = request.call_args.args[1]
        self.assertEqual(payload["intersects"], geometry)
        self.assertEqual(payload["collections"], ["sentinel-2-l2a"])

    @patch("infra.satellite.discover_scenes._request_json")
    def test_search_follows_only_official_next_page(self, request):
        request.side_effect = [
            {"features": [scene("first")], "links": [{"rel": "next", "href": "https://stac.dataspace.copernicus.eu/v1/search?token=page2"}]},
            {"features": [scene("second")], "links": []},
        ]
        geometry = polygon_feature()["features"][0]["geometry"]
        start = dt.datetime(2026, 11, 1, tzinfo=dt.timezone.utc)
        end = dt.datetime(2026, 12, 1, tzinfo=dt.timezone.utc)
        found = discover_scenes.search_scenes(geometry, start, end, 80, 100)
        self.assertEqual({item["id"] for item in found}, {"first", "second"})
        self.assertEqual(request.call_count, 2)
        self.assertIsNone(request.call_args.args[1])

    @patch("infra.satellite.discover_scenes._request_json")
    def test_rejects_external_pagination_before_request(self, request):
        request.return_value = {"features": [scene("first")], "links": [{"rel": "next", "href": "https://attacker.test/steal"}]}
        geometry = polygon_feature()["features"][0]["geometry"]
        start = dt.datetime(2026, 11, 1, tzinfo=dt.timezone.utc)
        end = dt.datetime(2026, 12, 1, tzinfo=dt.timezone.utc)
        with self.assertRaises(discover_scenes.CatalogError):
            discover_scenes.search_scenes(geometry, start, end, 80, 100)
        self.assertEqual(request.call_count, 1)


if __name__ == "__main__":
    unittest.main()
