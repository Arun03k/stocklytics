import unittest

import numpy as np

from forecast import MIN_CLOSES, features, forecast


class ForecastTests(unittest.TestCase):
    def test_short_series(self):
        closes = [100] * (MIN_CLOSES - 1)
        self.assertEqual(forecast(range(len(closes)), closes)["required"], MIN_CLOSES)

    def test_forward_target_and_feature_cutoff(self):
        closes = np.full(66, 100.0)
        closes[61:] *= np.exp(0.01)
        inputs, targets = features(closes)
        np.testing.assert_array_equal(inputs[0], np.zeros(8))
        self.assertAlmostEqual(targets[0], np.sqrt(252 / 5))

    def test_holdout_prices_cannot_affect_selection_or_earlier_predictions(self):
        closes = np.exp(np.random.default_rng(42).normal(0, 0.01, 400).cumsum())
        dates = list(range(len(closes)))
        original = forecast(dates, closes)
        closes[-1] *= 1.1
        changed = forecast(dates, closes)
        self.assertEqual(original["validation"], changed["validation"])
        self.assertEqual(original["model"], changed["model"])
        self.assertEqual(original["backtest"][:-1], changed["backtest"][:-1])
        last = original["backtest"][-1]
        self.assertEqual(last["end"], dates[-1])
        self.assertEqual(last["prediction"], changed["backtest"][-1]["prediction"])
        self.assertNotEqual(last["actual"], changed["backtest"][-1]["actual"])
        np.testing.assert_array_equal(np.diff([r["end"] for r in original["backtest"]]), 5)
