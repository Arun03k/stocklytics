from unittest import TestCase

import numpy as np

from anomalies import detect


class InsightsTest(TestCase):
    def test_isolated_move_and_missing_volume(self):
        rng = np.random.default_rng(42)
        dates = tuple(range(250))
        prices = np.exp(rng.normal(0, .005, 250).cumsum())
        volumes = tuple(rng.integers(800, 1200, 250).tolist())
        before = detect(dates, tuple(prices), volumes)
        after = detect(dates, tuple(prices), volumes[:-1] + (20000,))
        self.assertTrue(after["usesVolume"])
        self.assertTrue(after["sessions"][0]["flagged"])
        self.assertEqual(after["sessions"][1:], before["sessions"][1:])
        self.assertEqual(after["trainingSessions"], 210)
        prices[-1] *= 1.5
        result = detect(dates, tuple(prices), (None,) * 250)
        self.assertFalse(result["usesVolume"])
        self.assertTrue(result["sessions"][0]["flagged"])
        self.assertIsNone(result["sessions"][0]["volumeRatio"])
        self.assertEqual(detect((), (), ())["available"], 0)
