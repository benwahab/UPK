import unittest

import numpy as np

from infra.satellite.validate_tiles import analyze_tile


def tile(rgb_fn):
    rng = np.random.default_rng(1)
    rgba = np.zeros((256, 256, 4), dtype=np.uint8)
    rgba[:, :, :3] = rgb_fn(rng)
    rgba[:, :, 3] = 255
    return rgba


class ValidateTilesTests(unittest.TestCase):
    def test_natural_texture_passes(self):
        img = tile(lambda r: np.clip(120 + r.normal(0, 8, (256, 256, 1)), 0, 255).astype(np.uint8).repeat(3, axis=2))
        self.assertEqual(analyze_tile(img)["issues"], [])

    def test_flat_tile_is_flagged(self):
        img = tile(lambda r: np.full((256, 256, 3), 130, dtype=np.uint8))
        self.assertIn("flat_areas", analyze_tile(img)["issues"])

    def test_horizontal_bands_are_flagged(self):
        def bands(r):
            rows = np.clip(120 + r.normal(0, 25, (256, 1, 1)), 0, 255).astype(np.uint8)
            return np.repeat(np.repeat(rows, 256, axis=1), 3, axis=2)
        self.assertIn("streaks", analyze_tile(tile(bands))["issues"])

    def test_too_dark_and_saturated_are_flagged(self):
        dark = tile(lambda r: np.clip(2 + r.normal(0, 1, (256, 256, 3)), 0, 255).astype(np.uint8))
        self.assertIn("too_dark", analyze_tile(dark)["issues"])
        white = tile(lambda r: np.full((256, 256, 3), 255, dtype=np.uint8))
        self.assertIn("saturated", analyze_tile(white)["issues"])

    def test_empty_tile_is_flagged(self):
        self.assertEqual(analyze_tile(np.zeros((256, 256, 4), dtype=np.uint8))["issues"], ["no_opaque_pixel"])


if __name__ == "__main__":
    unittest.main()
