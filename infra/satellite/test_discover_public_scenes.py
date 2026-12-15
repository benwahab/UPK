import unittest
import datetime as dt
from unittest.mock import patch
from infra.satellite.discover_public_scenes import CatalogError, normalize_public_asset


class PublicAssetValidationTests(unittest.TestCase):
    def test_extracts_mgrs_tile_from_sentinel_item_id(self):
        from infra.satellite.discover_public_scenes import extract_mgrs_tile
        self.assertEqual(extract_mgrs_tile("S2C_T32PNV_20261214T095039_L2A"), "T32PNV")
        self.assertIsNone(extract_mgrs_tile("unknown-scene-id"))

    def test_accepts_public_s3_bucket(self):
        self.assertEqual(
            normalize_public_asset("s3://sentinel-cogs/path/to/B04.tif"),
            {"bucket": "sentinel-cogs", "key": "path/to/B04.tif", "region": "us-west-2"},
        )

    def test_accepts_public_https_bucket(self):
        self.assertEqual(
            normalize_public_asset("https://sentinel-cogs.s3.us-west-2.amazonaws.com/a/b.tif"),
            {"bucket": "sentinel-cogs", "key": "a/b.tif", "region": "us-west-2"},
        )

    def test_rejects_unknown_bucket(self):
        with self.assertRaises(CatalogError):
            normalize_public_asset("s3://private-bucket/a.tif")

    def test_rejects_external_https_host(self):
        with self.assertRaises(CatalogError):
            normalize_public_asset("https://example.com/a.tif")

    def test_rejects_path_traversal(self):
        with self.assertRaises(CatalogError):
            normalize_public_asset("s3://sentinel-cogs/a/../secret.tif")

    def test_rejects_signed_or_query_urls(self):
        with self.assertRaises(CatalogError):
            normalize_public_asset("https://sentinel-cogs.s3.us-west-2.amazonaws.com/a.tif?token=x")


    def test_search_scenes_follows_next_page_until_limit(self):
        from infra.satellite import discover_public_scenes as discovery

        def item(item_id):
            assets = {
                key: {"href": f"s3://sentinel-cogs/{item_id}/{band}.tif"}
                for key, band in (("blue", "B02"), ("green", "B03"),
                                  ("red", "B04"), ("scl", "SCL"))
            }
            return {
                "id": item_id, "collection": discovery.COLLECTION,
                "properties": {"datetime": "2026-12-14T10:00:00Z", "eo:cloud_cover": 5},
                "assets": assets,
            }

        first = {"features": [item("S2A_T31PCT_20261214T100000_L2A")],
                 "links": [{"rel": "next", "href": discovery.STAC_SEARCH,
                            "method": "POST", "body": {"token": "page-2"}}]}
        second = {
            "features": [item("S2A_T32PNU_20261214T100000_L2A")],
            "links": [{"rel": "next", "href": discovery.STAC_SEARCH,
                       "method": "POST", "body": {"token": "page-3"}}],
        }
        third = {"features": [item("S2A_T33PNU_20261214T100000_L2A")], "links": []}
        with patch.object(discovery, "request_stac", return_value=first) as first_page, \
             patch.object(discovery, "request_stac_next", side_effect=[second, third]) as next_page:
            scenes = discovery.search_scenes(
                {"type": "Polygon", "coordinates": []},
                dt.datetime(2026, 12, 1, tzinfo=dt.timezone.utc),
                dt.datetime(2026, 12, 15, tzinfo=dt.timezone.utc), 90, 100,
            )
        self.assertEqual(
            {scene["mgrs_tile"] for scene in scenes},
            {"T31PCT", "T32PNU", "T33PNU"},
        )
        first_page.assert_called_once()
        self.assertEqual(first_page.call_args.args[0]["limit"], 25)
        self.assertEqual(next_page.call_count, 2)

    def test_rejects_pagination_link_to_untrusted_host(self):
        from infra.satellite.discover_public_scenes import request_stac_next
        with self.assertRaises(CatalogError):
            request_stac_next({"href": "https://example.com/v1/search", "method": "GET"})


if __name__ == "__main__":
    unittest.main()
