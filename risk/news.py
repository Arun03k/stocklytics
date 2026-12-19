"""English company headlines from Google News and local FinBERT classification."""
import json
import re
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

import numpy as np
import onnxruntime as ort
from defusedxml import ElementTree
from tokenizers import Tokenizer

MODEL = Path(__file__).parent / "finbert"
NAMES = {
    "AAPL": "Apple", "GOOGL": "Alphabet", "MSFT": "Microsoft", "TSLA": "Tesla",
    "AMZN": "Amazon", "SAP.DE": "SAP SE", "SIE.DE": "Siemens AG", "ALV.DE": "Allianz",
    "RELIANCE.NS": "Reliance Industries", "TCS.NS": "Tata Consultancy Services",
    "INFY.NS": "Infosys",
}
REFERENCE_PAGES = re.compile(
    r"(?:stock|share) price(?:,? news|, chart| - live| today live| prediction| forecast)"
    r"|stock (?:forum|major holders|forecasts$)|earnings call transcript", re.I
)
UNRELATED = {
    "SIE.DE": re.compile(r"Siemens (?:Energy|Healthineers|Pakistan|India)", re.I),
    "ALV.DE": re.compile(r"\bGAA\b|Allianz (?:Arena|Stadium|Funds|Technology Trust)", re.I),
    "RELIANCE.NS": re.compile(r"Reliance (?:Power|Infrastructure|Capital|Communications)", re.I),
}


class FinBERT:
    def __init__(self):
        self.labels = json.loads((MODEL / "config.json").read_text())["id2label"]
        self.tokenizer = Tokenizer.from_file(str(MODEL / "tokenizer.json"))
        self.tokenizer.enable_truncation(max_length=128)
        self.tokenizer.enable_padding()
        options = ort.SessionOptions()
        options.intra_op_num_threads = 2
        self.session = ort.InferenceSession(
            str(MODEL / "model_quantized.onnx"), options, providers=["CPUExecutionProvider"]
        )

    def classify(self, headlines):
        if not headlines:
            return []
        batch = self.tokenizer.encode_batch(headlines)
        inputs = {
            "input_ids": np.array([item.ids for item in batch], dtype=np.int64),
            "attention_mask": np.array([item.attention_mask for item in batch], dtype=np.int64),
            "token_type_ids": np.array([item.type_ids for item in batch], dtype=np.int64),
        }
        logits = self.session.run(None, {i.name: inputs[i.name] for i in self.session.get_inputs()})[0]
        weights = np.exp(logits - logits.max(axis=1, keepdims=True))
        probabilities = weights / weights.sum(axis=1, keepdims=True)
        return [
            {"label": self.labels[str(row.argmax())].lower(), "confidence": round(float(row.max()), 4)}
            for row in probabilities
        ]


def parse_feed(content, name, symbol, now):
    aliases = [name, re.sub(r"\s+(?:AG|SE|Ltd\.?|Inc\.?|Limited|Corporation)$", "", name, flags=re.I)]
    ticker = symbol.split(".")[0]
    if len(ticker) >= 3:
        aliases.append(ticker)
    pattern = re.compile(r"(?<!\w)(?:" + "|".join(re.escape(a) for a in aliases) + r")(?!\w)", re.I)
    articles = []
    for item in ElementTree.fromstring(content).findall("./channel/item"):
        source = (item.findtext("source") or "").strip()
        title = (item.findtext("title") or "").removesuffix(" - " + source).strip()
        link = item.findtext("link") or ""
        if not source or not link.startswith("https://news.google.com/") or not pattern.search(title):
            continue
        if REFERENCE_PAGES.search(title) or (symbol in UNRELATED and UNRELATED[symbol].search(title)):
            continue
        try:
            published = parsedate_to_datetime(item.findtext("pubDate") or "").astimezone(timezone.utc)
        except (TypeError, ValueError, OverflowError):
            continue
        if now - timedelta(days=7) <= published <= now:
            articles.append({"title": title, "url": link, "source": source, "publishedAt": published.isoformat()})
    unique = {}
    for article in sorted(articles, key=lambda a: a["publishedAt"], reverse=True):
        key = re.sub(r"\W+", "", article["title"].casefold())
        unique.setdefault(key, article)
    return list(unique.values())[:12]


classifier = FinBERT()


@lru_cache(maxsize=128)
def sentiment(symbol, company, market, time_bucket):
    name = NAMES.get(symbol, company)
    country = {"US": "US", "Europe": "GB", "India": "IN"}[market]
    params = urlencode({"q": f"{name} stock when:7d", "hl": f"en-{country}",
                        "gl": country, "ceid": f"{country}:en"})
    request = Request("https://news.google.com/rss/search?" + params, headers={"User-Agent": "Stocklytics/1.0"})
    with urlopen(request, timeout=8) as response:
        content = response.read(2_000_000)
    now = datetime.now(timezone.utc)
    articles = parse_feed(content, name, symbol, now)
    predictions = classifier.classify([article["title"] for article in articles])
    counts = {"positive": 0, "neutral": 0, "negative": 0}
    for article, prediction in zip(articles, predictions, strict=True):
        article.update(prediction)
        counts[prediction["label"]] += 1
    return {"articles": articles, "counts": counts, "fetchedAt": now.isoformat()}
