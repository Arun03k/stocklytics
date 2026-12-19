from datetime import datetime, timezone
from unittest import TestCase

import numpy as np

from anomalies import detect
from news import classifier, parse_feed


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

    def test_finbert_labels(self):
        result = classifier.classify([
            "Net profit increased by 50 percent from the previous year.",
            "The company reported a sharp decline in revenue and heavy losses.",
            "The company is headquartered in London.",
        ])
        self.assertEqual([x["label"] for x in result], ["positive", "negative", "neutral"])
        self.assertTrue(all(0 <= x["confidence"] <= 1 for x in result))

    def test_deduplication_company_dates_and_links(self):
        def item(title, day=14, link="https://news.google.com/rss/articles/123"):
            return f"""<item><title>{title} - Press</title><link>{link}</link>
                <source>Press</source><pubDate>{day} Dec 2026 10:00:00 GMT</pubDate></item>"""

        items = [
            item("Siemens wins order"), item("Siemens wins order", 15),
            item("Siemens Energy shares rise"), item("Other company"),
            item("Siemens old", 2), item("Siemens future", 22),
            item("Siemens unsafe", link="javascript:void(0)"),
        ]
        feed = "<rss><channel>" + "".join(items) + "</channel></rss>"
        now = datetime(2026, 12, 16, tzinfo=timezone.utc)
        articles = parse_feed(feed, "Siemens AG", "SIE.DE", now)
        self.assertEqual([a["title"] for a in articles], ["Siemens wins order"])
        self.assertTrue(articles[0]["publishedAt"].startswith("2026-12-15"))
