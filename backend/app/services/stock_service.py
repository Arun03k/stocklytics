"""A reproducible, continuous simulated feed. All timestamps use UTC."""
from datetime import UTC, datetime
from functools import lru_cache
from math import sin
from time import time
from typing import Literal

from app.core.config import SYMBOLS
from app.models.schemas import StockHistoryResponse, StockQuote, TimeSeriesData

# Reference prices, daily volumes and shares are illustrative.
COMPANIES = {
    "AAPL": ("Apple Inc.", 187.56, 58_000_000, 15_000_000_000),
    "GOOGL": ("Alphabet Inc.", 142.38, 27_000_000, 12_000_000_000),
    "MSFT": ("Microsoft Corporation", 382.14, 24_000_000, 7_400_000_000),
    "TSLA": ("Tesla, Inc.", 242.65, 92_000_000, 3_200_000_000),
    "AMZN": ("Amazon.com, Inc.", 178.21, 43_000_000, 10_400_000_000),
}
if not SYMBOLS or set(SYMBOLS) - COMPANIES.keys():
    raise ValueError("SYMBOLS must contain one or more symbols from " + ", ".join(COMPANIES))

DAY = 86400
Timeframe = Literal["1d", "5d", "1w", "1m", "3m", "6m", "y", "2y", "5y"]
# Each pair gives candle count and width, ending with the current partial candle.
WINDOWS = {
    "1d": (24, 3600), "5d": (5, DAY), "1w": (7, DAY), "1m": (30, DAY),
    "3m": (90, DAY), "6m": (180, DAY), "y": (365, DAY),
    "2y": (104, 7 * DAY), "5y": (260, 7 * DAY),
}


def feed_time() -> int:
    return int(time()) // 5 * 5


def price(symbol: str, timestamp: int) -> float:
    base = COMPANIES[symbol][1]
    phase = base + timestamp / DAY
    wave = 0.045 * sin(phase / 8) + 0.018 * sin(phase * 2.4) + 0.004 * sin(phase * 25)
    return round(base * (1 + wave + 0.0007 * sin(timestamp / 67 + base)), 2)


def volume(symbol: str, start: int, end: int) -> int:
    return round(COMPANIES[symbol][2] * (end - start + 1) / DAY)


def quote(symbol: str, timestamp: int) -> StockQuote:
    name, _, avg_volume, shares = COMPANIES[symbol]
    day_start = timestamp // DAY * DAY
    previous = price(symbol, day_start - 1)
    latest = price(symbol, timestamp)
    return StockQuote(
        symbol=symbol, company_name=name, latest_price=latest,
        change=round(latest - previous, 2), change_percent=round(100 * (latest / previous - 1), 2),
        volume=volume(symbol, day_start, timestamp), avg_volume=avg_volume,
        market_cap=round(latest * shares), last_updated=datetime.fromtimestamp(timestamp, UTC),
    )


@lru_cache(maxsize=8192)
def candle(symbol: str, start: int, end: int) -> TimeSeriesData:
    # OHLC values summarize 25 evenly spaced samples in each candle.
    samples = [price(symbol, start + (end - start) * i // 24) for i in range(25)]
    return TimeSeriesData(
        timestamp=datetime.fromtimestamp(start, UTC), open=samples[0], high=max(samples),
        low=min(samples), close=samples[-1], volume=volume(symbol, start, end),
    )


def history(symbol: str, timeframe: Timeframe, timestamp: int) -> StockHistoryResponse:
    count, width = WINDOWS[timeframe]
    last = timestamp // width * width
    first = last - (count - 1) * width
    return StockHistoryResponse(
        symbol=symbol, company_name=COMPANIES[symbol][0], timeframe=timeframe,
        data=[candle(symbol, start, min(start + width - 1, timestamp))
              for start in range(first, last + 1, width)],
    )
