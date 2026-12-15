import json
import sys
import tempfile
import unittest
from io import BytesIO
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from infra.satellite.check_copernicus_s3 import (
    PreflightError, check_asset, run_preflight, s3_key,
)


class FakeS3:
    def __init__(self, status=206):
        self.status = status
        self.calls = []

    def head_object(self, **kwargs):
        self.calls.append(("head", kwargs))
        return {"ContentLength": 100000}

    def get_object(self, **kwargs):
        self.calls.append(("get", kwargs))
        return {
            "ResponseMetadata": {"HTTPStatusCode": self.status},
            "ContentRange": "bytes 0-16383/100000" if self.status == 206 else "",
            "Body": BytesIO(b"x" * 16384),
        }


class CopernicusS3PreflightTests(unittest.TestCase):
    def test_only_official_sentinel_s3_keys_are_accepted(self):
        self.assertEqual(
            s3_key("s3://eodata/Sentinel-2/path/blue.jp2"),
            "Sentinel-2/path/blue.jp2",
        )
        for href in (
            "s3://other/Sentinel-2/blue.jp2",
            "s3://eodata/other/blue.jp2",
            "https://example.com/blue.jp2",
            "s3://eodata/Sentinel-2/../secret",
        ):
            with self.subTest(href=href), self.assertRaises(PreflightError):
                s3_key(href)

    def test_checks_head_and_exact_partial_range(self):
        client = FakeS3()
        result = check_asset(client, "Sentinel-2/path/blue.jp2")
        self.assertEqual(result["range_bytes_verified"], 16384)
        self.assertEqual(client.calls[1][1]["Range"], "bytes=0-16383")

    def test_rejects_server_that_ignores_range_request(self):
        with self.assertRaises(PreflightError):
            check_asset(FakeS3(status=200), "Sentinel-2/path/blue.jp2")

    def test_requires_credentials_before_network_client_creation(self):
        with tempfile.TemporaryDirectory() as directory:
            manifest = Path(directory) / "manifest.json"
            manifest.write_text(json.dumps({"scenes": []}), encoding="utf-8")
            with self.assertRaises(PreflightError):
                run_preflight(manifest, "", "")

    def test_checks_four_assets_without_full_download(self):
        assets = {
            name: f"s3://eodata/Sentinel-2/product/{name}.jp2"
            for name in ("blue", "green", "red", "scl")
        }
        with tempfile.TemporaryDirectory() as directory:
            manifest = Path(directory) / "manifest.json"
            manifest.write_text(json.dumps({"scenes": [{
                "id": "scene-test", "datetime": "2026-12-01T10:00:00Z",
                "assets": assets,
            }]}), encoding="utf-8")
            fake = FakeS3()
            fake_module = SimpleNamespace(client=lambda *args, **kwargs: fake)
            with patch.dict(sys.modules, {"boto3": fake_module}):
                result = run_preflight(manifest, "access", "secret")
            self.assertEqual(result["result"], "authenticated_range_reads_verified")
            self.assertEqual(len(result["checks"]), 4)
            self.assertEqual(len([call for call in fake.calls if call[0] == "get"]), 4)


if __name__ == "__main__":
    unittest.main()
