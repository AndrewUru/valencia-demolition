"""Offline checks for the PNOA measurement pipeline; no network access."""
import importlib.util
import json
from pathlib import Path
import unittest

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("import_roofs", ROOT / "scripts/import-roofs.py")
roofs = importlib.util.module_from_spec(spec)
spec.loader.exec_module(roofs)


class RoofMeasurements(unittest.TestCase):
    def test_packed_coordinates_and_projection_match_the_complex_frame(self):
        blocks = roofs.blocks_from(json.loads((ROOT / "src/geo/city.json").read_text(encoding="utf8"))["blocks"])
        self.assertGreater(len(blocks), 20000)
        self.assertTrue(all(b["height"] >= 3 and len(b["ring"]) >= 3 for b in blocks))
        arts = json.loads((ROOT / "src/geo/arts.json").read_text(encoding="utf8"))
        mercator = roofs.transforms(arts)
        x, y = mercator(0, 0)
        self.assertAlmostEqual(x, arts["center"][0] * np.pi / 180 * 6378137, places=5)
        self.assertAlmostEqual(y, np.log(np.tan(np.pi / 4 + arts["center"][1] * np.pi / 360)) * 6378137, places=5)
        # Local +x points south-east; +z points south-west.
        east, south = mercator(100, 0), mercator(0, 100)
        self.assertGreater(east[0], x)
        self.assertLess(east[1], y)
        self.assertLess(south[0], x)
        self.assertLess(south[1], y)

    def test_roof_colour_rejects_trees_dark_shadows_and_edge_pixels(self):
        image = Image.new("RGB", (80, 80), (20, 190, 25))
        draw = ImageDraw.Draw(image)
        draw.rectangle((10, 10, 70, 70), fill=(165, 100, 75))
        draw.rectangle((10, 10, 70, 22), fill=(12, 12, 12))
        draw.rectangle((10, 23, 22, 70), fill=(20, 130, 20))
        result = roofs.roof_pixels(image, [(10, 10), (70, 10), (70, 70), (10, 70)])
        self.assertIsNotNone(result)
        np.testing.assert_array_equal(result[0], [165, 100, 75])
        self.assertGreater(result[1], 40)
        self.assertIsNone(roofs.roof_pixels(Image.new("RGB", (80, 80), (12, 12, 12)), [(10, 10), (70, 10), (70, 70), (10, 70)]))


if __name__ == "__main__":
    unittest.main()
