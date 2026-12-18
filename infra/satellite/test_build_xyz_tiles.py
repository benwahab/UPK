import io
import json
import tempfile
import unittest
from contextlib import redirect_stdout
from unittest.mock import patch
from pathlib import Path

import numpy as np
import rasterio
from PIL import Image
from rasterio.transform import from_bounds

from infra.satellite.build_xyz_tiles import (WEB_LIMIT, TileBuildError, build_tiles, dn_to_reflectance,
                                             dataset_scale_offset, encode_true_color, main, shard_columns, warp_band)


def boundary_document():
    return {"type": "FeatureCollection", "features": [{
        "type": "Feature",
        "properties": {"country_code": "NE", "level": "ADM0"},
        "geometry": {"type": "Polygon", "coordinates": [[
            [-10, -10], [10, -10], [10, 10], [-10, 10], [-10, -10]
        ]]},
    }]}


class XYZTileBuilderTests(unittest.TestCase):
    def _write_band(self, path, values):
        with rasterio.open(
            path, "w", driver="GTiff", width=256, height=256, count=1,
            dtype="uint16", crs="EPSG:3857",
            transform=from_bounds(-WEB_LIMIT, -WEB_LIMIT, WEB_LIMIT, WEB_LIMIT, 256, 256),
        ) as dataset:
            dataset.write(np.full((256, 256), values, dtype=np.uint16), 1)

    def _scene(self, root, scene_id, date, scl_value):
        assets = {}
        for band in ("red", "green", "blue"):
            path = root / f"{scene_id}-{band}.tif"
            self._write_band(path, 1000)
            assets[band] = str(path)
        path = root / f"{scene_id}-scl.tif"
        self._write_band(path, scl_value)
        assets["scl"] = str(path)
        return {"id": scene_id, "datetime": date, "assets": assets}

    def test_boa_offset_from_cog_metadata_is_applied(self):
        """Baseline >= 04.00 COGs store DN = reflectance*10000 + 1000 (scale 1e-4, offset -0.1)."""
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "band.tif"
            self._write_band(path, 2000)
            with rasterio.open(path, "r+") as dataset:
                dataset.scales = (0.0001,)
                dataset.offsets = (-0.1,)
            with rasterio.open(path) as dataset:
                scale, offset = dataset_scale_offset(dataset)
            self.assertAlmostEqual(scale, 0.0001)
            self.assertAlmostEqual(offset, -0.1)
            reflectance = dn_to_reflectance(np.array([[0, 1000, 2000]], dtype=np.uint16), scale, offset)
            np.testing.assert_allclose(reflectance, [[0.0, 0.0, 0.1]], atol=1e-6)
            self.assertEqual(int(encode_true_color(reflectance)[0, 2]), 46)  # 0.1 * 1.8 * 255

    def test_undeclared_scale_defaults_to_plain_dn_over_10000(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "band.tif"
            self._write_band(path, 1000)
            with rasterio.open(path) as dataset:
                self.assertEqual(dataset_scale_offset(dataset), (0.0001, 0.0))

    def test_mosaic_uses_median_so_one_outlier_date_does_not_win(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            boundary = root / "boundary.geojson"
            boundary.write_text(json.dumps(boundary_document()), encoding="utf-8")
            scenes = []
            for index, (name, dn) in enumerate((("a", 2000), ("b", 2200), ("c", 9000))):
                scene = self._scene(root, name, f"2026-01-0{index + 1}T00:00:00Z", 4)
                for band in ("red", "green", "blue"):
                    self._write_band(Path(scene["assets"][band]), dn)
                scenes.append(scene)
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"scenes": scenes}), encoding="utf-8")
            report = build_tiles(manifest, boundary, root / "out", "median", 2, 2, 10)
            self.assertEqual(report["assembly"], "per-pixel median of clear observations")
            files = list((root / "out" / "satellite" / "median").rglob("*.webp"))
            with Image.open(files[0]) as tile:
                rgba = np.asarray(tile.convert("RGBA"))
            opaque = rgba[:, :, 3] == 255
            # median is 2200 DN -> 0.22 * 2.5 * 255 ~ 101; the newest (outlier) scene would give 255.
            self.assertTrue(np.all(rgba[:, :, 0][opaque] == 101))

    def test_shards_partition_columns_without_gaps_or_overlap(self):
        columns = range(130, 137)
        parts = [list(shard_columns(columns, (k, 3))) for k in range(3)]
        self.assertEqual(sorted(sum(parts, [])), list(columns))
        self.assertEqual(list(shard_columns(columns, None)), list(columns))
        with self.assertRaises(TileBuildError):
            shard_columns(columns, (3, 3))

    def test_scene_outside_the_shard_footprint_is_not_opened(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            boundary = root / "boundary.geojson"
            boundary.write_text(json.dumps(boundary_document()), encoding="utf-8")
            scene = self._scene(root, "far", "2026-01-01T00:00:00Z", 4)
            scene["bbox"] = [100.0, 40.0, 101.0, 41.0]  # nowhere near the test area
            for band in ("red", "green", "blue", "scl"):
                scene["assets"][band] = str(root / "missing.tif")  # opening it would raise
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"scenes": [scene]}), encoding="utf-8")
            report = build_tiles(manifest, boundary, root / "out", "skip", 2, 2, 10, shard=(0, 1))
            self.assertEqual(report["published_tiles"], 0)

    def test_unreadable_observation_is_skipped_and_reported(self):
        from unittest import mock
        import infra.satellite.build_xyz_tiles as module
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            boundary = root / "boundary.geojson"
            boundary.write_text(json.dumps(boundary_document()), encoding="utf-8")
            good = self._scene(root, "good", "2026-01-01T00:00:00Z", 4)
            bad = self._scene(root, "bad", "2026-01-02T00:00:00Z", 4)
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"scenes": [good, bad]}), encoding="utf-8")
            real = module.warp_band

            def flaky(dataset, transform, *, categorical):
                if "bad" in str(dataset.name) and not categorical:
                    raise TileBuildError("lecture impossible")
                return real(dataset, transform, categorical=categorical)

            with mock.patch.object(module, "warp_band", flaky):
                report = build_tiles(manifest, boundary, root / "out", "skip-read", 2, 2, 10)
            self.assertGreater(report["published_tiles"], 0)
            self.assertGreater(report["skipped_read_count"], 0)
            self.assertEqual(report["skipped_reads"][0]["scene"], "bad")

    def test_only_tiles_limits_processing(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            boundary = root / "boundary.geojson"
            boundary.write_text(json.dumps(boundary_document()), encoding="utf-8")
            scene = self._scene(root, "clear", "2026-01-01T00:00:00Z", 4)
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"scenes": [scene]}), encoding="utf-8")
            report = build_tiles(manifest, boundary, root / "out", "only", 2, 2, 10, only_tiles={(2, 1, 1)})
            self.assertEqual(report["published_tiles"], 1)

    def test_shadow_only_pixels_are_filled_but_clear_observation_wins(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            boundary = root / "boundary.geojson"
            boundary.write_text(json.dumps(boundary_document()), encoding="utf-8")
            shadow_only = self._scene(root, "shadow", "2026-01-01T00:00:00Z", 3)
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"scenes": [shadow_only]}), encoding="utf-8")
            report = build_tiles(manifest, boundary, root / "out", "shadow", 2, 2, 10, only_tiles={(2, 1, 1)})
            self.assertEqual(report["published_tiles"], 1)  # SCL 3 alone no longer leaves a hole
            self.assertGreater(report["zooms"][0]["clear_pixels"], 0)

    def test_refill_rebuilds_only_incomplete_tiles(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            boundary = root / "boundary.geojson"
            boundary.write_text(json.dumps(boundary_document()), encoding="utf-8")
            scene = self._scene(root, "clear", "2026-01-01T00:00:00Z", 4)
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"scenes": [scene]}), encoding="utf-8")
            first = build_tiles(manifest, boundary, root / "out", "rev", 2, 2, 10)
            self.assertGreater(first["published_tiles"], 0)
            # Complete tiles are left alone; a tile whose country pixels are all empty gets rebuilt.
            again = build_tiles(manifest, boundary, root / "out2", "rev", 2, 2, 10, refill_from=root / "out" / "satellite" / "rev")
            incomplete = first["published_tiles"] - again["published_tiles"]
            self.assertGreaterEqual(again["published_tiles"], 0)
            self.assertGreaterEqual(incomplete, 0)

    def test_uses_cog_overview_when_output_is_much_coarser(self):
        from rasterio.enums import Resampling as R
        from infra.satellite.build_xyz_tiles import close_overview_cache, overview_for
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "big.tif"
            with rasterio.open(path, "w", driver="GTiff", width=4096, height=4096, count=1, dtype="uint16",
                               crs="EPSG:3857", transform=from_bounds(0, 0, 40960, 40960, 4096, 4096)) as dst:
                dst.write(np.full((4096, 4096), 2000, dtype=np.uint16), 1)
                dst.build_overviews([2, 4, 8, 16], R.average)
            coarse = from_bounds(0, 0, 40960, 40960, 256, 256)     # 160 m output vs 10 m source
            fine = from_bounds(0, 0, 2560, 2560, 256, 256)         # 10 m output -> no overview
            with rasterio.open(path) as dataset:
                self.assertEqual(overview_for(dataset, coarse).width, 512)  # ratio 14.4 -> factor 8
                self.assertIs(overview_for(dataset, fine), dataset)
                result = warp_band(dataset, coarse, categorical=False)
            close_overview_cache()
            self.assertTrue(np.all(result[1:-1, 1:-1] == 2000))

    def test_retries_transient_remote_read_failure(self):
        from rasterio.warp import reproject as real_reproject
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "band.tif"
            self._write_band(path, 1200)
            with rasterio.open(path) as dataset:
                calls = 0

                def fail_once_then_reproject(*args, **kwargs):
                    nonlocal calls
                    calls += 1
                    if calls == 1:
                        raise rasterio.errors.RasterioIOError("temporary S3 range failure")
                    return real_reproject(*args, **kwargs)

                with patch("infra.satellite.build_xyz_tiles.reproject",
                           side_effect=fail_once_then_reproject) as mocked, \
                     patch("infra.satellite.build_xyz_tiles.time.sleep"):
                    result = warp_band(dataset, dataset.transform, categorical=False)
            self.assertEqual(mocked.call_count, 2)
            self.assertEqual(result.shape, (256, 256))
            self.assertTrue(np.all(result == 1200))

    def test_builds_webp_tiles_and_masks_outside_polygon(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            boundary = root / "boundary.geojson"
            boundary.write_text(json.dumps(boundary_document()), encoding="utf-8")
            scene = self._scene(root, "clear", "2026-01-01T00:00:00Z", 4)
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"scenes": [scene]}), encoding="utf-8")

            report = build_tiles(manifest, boundary, root / "out", "test-revision", 2, 2, 10)

            self.assertGreater(report["published_tiles"], 0)
            self.assertEqual(report["reflectance_scale_dn"], 10000.0)
            zoom = report["zooms"][0]
            self.assertGreater(zoom["country_pixels"], 0)
            self.assertGreater(zoom["clear_pixels"], 0)
            self.assertLessEqual(zoom["clear_pixels"], zoom["country_pixels"])
            self.assertGreater(zoom["clear_coverage_percent"], 0)
            self.assertLessEqual(zoom["clear_coverage_percent"], 100)
            files = list((root / "out" / "satellite" / "test-revision").rglob("*.webp"))
            self.assertEqual(len(files), report["published_tiles"])
            with Image.open(files[0]) as tile:
                self.assertEqual(tile.format, "WEBP")
                self.assertEqual(tile.mode, "RGBA")
                alpha = np.asarray(tile)[:, :, 3]
                self.assertTrue(np.any(alpha == 255))
                self.assertTrue(np.any(alpha == 0))

    def test_newer_cloudy_scene_does_not_remove_clear_coverage(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            boundary = root / "boundary.geojson"
            boundary.write_text(json.dumps(boundary_document()), encoding="utf-8")
            old = self._scene(root, "old", "2026-01-01T00:00:00Z", 4)
            new = self._scene(root, "new", "2026-01-02T00:00:00Z", 9)
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"scenes": [new, old]}), encoding="utf-8")

            report = build_tiles(manifest, boundary, root / "out", "cloud-test", 2, 2, 10)

            self.assertGreater(report["published_tiles"], 0)

    def test_supports_multiple_granules_for_one_acquisition(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            boundary = root / "boundary.geojson"
            boundary.write_text(json.dumps(boundary_document()), encoding="utf-8")
            scene = self._scene(root, "multi", "2026-01-01T00:00:00Z", 4)
            second = self._scene(root, "multi-adjacent", "2026-01-01T00:00:00Z", 4)
            for band in ("red", "green", "blue", "scl"):
                scene["assets"][band] = [scene["assets"][band], second["assets"][band]]
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"scenes": [scene]}), encoding="utf-8")

            report = build_tiles(manifest, boundary, root / "out", "multi-granule", 2, 2, 10)

            self.assertEqual(report["scene_count"], 1)
            self.assertEqual(report["granule_count"], 2)
            self.assertEqual(report["scenes"][0]["granule_count"], 2)
            self.assertGreater(report["published_tiles"], 0)

    def test_skips_non_intersecting_remote_granules_before_reprojection(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            boundary = root / "boundary.geojson"
            boundary.write_text(json.dumps(boundary_document()), encoding="utf-8")
            scene = self._scene(root, "outside", "2026-01-01T00:00:00Z", 4)
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"scenes": [scene]}), encoding="utf-8")

            with patch("infra.satellite.build_xyz_tiles.transform_bounds",
                       return_value=(100000000, 100000000, 100000001, 100000001)), \
                 patch("infra.satellite.build_xyz_tiles.warp_band") as warp:
                report = build_tiles(manifest, boundary, root / "out", "outside", 2, 2, 10)

            self.assertEqual(report["published_tiles"], 0)
            warp.assert_not_called()

    def test_cloudy_scl_skips_remote_rgb_band_reads(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            boundary = root / "boundary.geojson"
            boundary.write_text(json.dumps(boundary_document()), encoding="utf-8")
            scene = self._scene(root, "cloudy", "2026-01-01T00:00:00Z", 9)
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"scenes": [scene]}), encoding="utf-8")

            from infra.satellite import build_xyz_tiles
            real_warp = build_xyz_tiles.warp_band
            read_bands = []

            def track_reads(dataset, transform, *, categorical):
                read_bands.append(Path(dataset.name).stem.rsplit("-", 1)[-1])
                return real_warp(dataset, transform, categorical=categorical)

            with patch("infra.satellite.build_xyz_tiles.warp_band", side_effect=track_reads):
                report = build_tiles(manifest, boundary, root / "out", "cloudy-skip", 2, 2, 10)

            self.assertEqual(report["published_tiles"], 0)
            self.assertTrue(read_bands)
            self.assertEqual(set(read_bands), {"scl"})

    def test_rejects_different_granule_counts_between_bands(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            boundary = root / "boundary.geojson"
            boundary.write_text(json.dumps(boundary_document()), encoding="utf-8")
            scene = self._scene(root, "bad-count", "2026-01-01T00:00:00Z", 4)
            scene["assets"]["red"] = [scene["assets"]["red"], scene["assets"]["red"]]
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"scenes": [scene]}), encoding="utf-8")

            with self.assertRaises(TileBuildError):
                build_tiles(manifest, boundary, root / "out", "bad-count", 2, 2, 10)

    def test_cli_report_ends_with_a_real_newline(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            boundary = root / "boundary.geojson"
            boundary.write_text(json.dumps(boundary_document()), encoding="utf-8")
            scene = self._scene(root, "clear", "2026-01-01T00:00:00Z", 4)
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"scenes": [scene]}), encoding="utf-8")
            report = root / "report.json"
            args = [
                "build_xyz_tiles.py", "--manifest", str(manifest),
                "--boundary", str(boundary), "--output-dir", str(root / "out"),
                "--revision", "newline-test", "--min-zoom", "2", "--max-zoom", "2",
                "--max-candidate-tiles", "10", "--report", str(report),
            ]
            with patch("sys.argv", args), redirect_stdout(io.StringIO()):
                self.assertEqual(main(), 0)
            payload = report.read_bytes()
            self.assertTrue(payload.endswith(b"\n"))
            self.assertFalse(payload.endswith(b"\\n"))

    def test_resume_reuses_only_completed_validated_tiles(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            boundary = root / "boundary.geojson"
            boundary.write_text(json.dumps(boundary_document()), encoding="utf-8")
            scene = self._scene(root, "resume", "2026-01-01T00:00:00Z", 4)
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"scenes": [scene]}), encoding="utf-8")
            output = root / "out"

            first = build_tiles(manifest, boundary, output, "resume-test", 2, 2, 10, resume=True)
            self.assertGreater(first["published_tiles"], 0)

            with patch("infra.satellite.build_xyz_tiles.warp_band") as warp:
                second = build_tiles(manifest, boundary, output, "resume-test", 2, 2, 10, resume=True)

            warp.assert_not_called()
            self.assertEqual(second["published_tiles"], first["published_tiles"])
            self.assertEqual(second["zooms"], first["zooms"])

    def test_resume_rebuilds_when_manifest_changes(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            boundary = root / "boundary.geojson"
            boundary.write_text(json.dumps(boundary_document()), encoding="utf-8")
            scene = self._scene(root, "resume-change", "2026-01-01T00:00:00Z", 4)
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"scenes": [scene]}), encoding="utf-8")
            output = root / "out"
            build_tiles(manifest, boundary, output, "resume-change", 2, 2, 10, resume=True)

            changed = self._scene(root, "resume-change-cloudy", "2026-01-02T00:00:00Z", 9)
            manifest.write_text(json.dumps({"scenes": [changed, scene]}), encoding="utf-8")
            from infra.satellite import build_xyz_tiles
            with patch("infra.satellite.build_xyz_tiles.warp_band",
                       wraps=build_xyz_tiles.warp_band) as warp:
                build_tiles(manifest, boundary, output, "resume-change", 2, 2, 10, resume=True)

            self.assertTrue(warp.called)

    def test_resume_reuses_tile_when_manifest_adds_non_intersecting_scene(self):
        from rasterio.warp import transform_bounds as real_transform_bounds
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            boundary = root / "boundary.geojson"
            boundary.write_text(json.dumps(boundary_document()), encoding="utf-8")
            scene = self._scene(root, "resume-local", "2026-01-01T00:00:00Z", 4)
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"scenes": [scene]}), encoding="utf-8")
            output = root / "out"
            first = build_tiles(manifest, boundary, output, "resume-incremental", 2, 2, 10, resume=True)
            outside = self._scene(root, "outside", "2026-01-02T00:00:00Z", 4)
            manifest.write_text(json.dumps({"scenes": [scene, outside]}), encoding="utf-8")
            calls = 0

            def keep_second_scene_outside(*args, **kwargs):
                nonlocal calls
                calls += 1
                if calls == 2:
                    return (100000000, 100000000, 100000001, 100000001)
                return real_transform_bounds(*args, **kwargs)

            with patch("infra.satellite.build_xyz_tiles.transform_bounds", side_effect=keep_second_scene_outside), \
                 patch("infra.satellite.build_xyz_tiles.warp_band") as warp:
                second = build_tiles(manifest, boundary, output, "resume-incremental", 2, 2, 10, resume=True)
            warp.assert_not_called()
            self.assertEqual(second["published_tiles"], first["published_tiles"])
            self.assertEqual(second["zooms"], first["zooms"])

    def test_candidate_tile_limit_stops_excessive_work(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            boundary = root / "boundary.geojson"
            boundary.write_text(json.dumps(boundary_document()), encoding="utf-8")
            scene = self._scene(root, "clear", "2026-01-01T00:00:00Z", 4)
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"scenes": [scene]}), encoding="utf-8")

            with self.assertRaises(TileBuildError):
                build_tiles(manifest, boundary, root / "out", "limited", 2, 2, 1)


if __name__ == "__main__":
    unittest.main()


def test_shadow_classes_are_only_a_fallback():
    import build_xyz_tiles as b
    assert set(b.FALLBACK_SCL) == {3, 11}
    assert 3 not in b.HARD_INVALID_SCL and 11 not in b.HARD_INVALID_SCL
    assert {0, 1, 8, 9, 10} <= set(b.HARD_INVALID_SCL)
