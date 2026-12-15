import unittest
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


if __name__ == "__main__":
    unittest.main()
