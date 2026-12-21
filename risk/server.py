from datetime import date
from functools import lru_cache
from threading import Lock
from time import time
from typing import Literal
from xml.etree.ElementTree import ParseError

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field, NonNegativeInt, PositiveFloat

from anomalies import detect
from forecast import forecast
from news import sentiment

app = FastAPI()
training = Lock()


class History(BaseModel):
    dates: list[date] = Field(max_length=2000)
    closes: list[PositiveFloat] = Field(max_length=2000)


class TradingHistory(History):
    volumes: list[NonNegativeInt | None] = Field(max_length=2000)


class Listing(BaseModel):
    symbol: str = Field(min_length=1, max_length=25)
    company: str = Field(min_length=1, max_length=200)
    market: Literal["US", "Europe", "India"]


@app.get("/health")
def health():
    return {"ready": True}


@app.post("/sentiment")
def headlines(listing: Listing):
    try:
        return sentiment(listing.symbol, listing.company, listing.market, int(time() // 600))
    except (OSError, ParseError) as exc:
        raise HTTPException(502, "News feed unavailable") from exc


@app.post("/anomalies")
def activity(history: TradingHistory):
    try:
        return detect(tuple(history.dates), tuple(history.closes), tuple(history.volumes))
    except ValueError as exc:
        raise HTTPException(422, "Invalid trading history") from exc


@lru_cache(maxsize=128)
def cached_forecast(dates, closes):
    return forecast(dates, closes)


@app.post("/forecast")
def calculate(history: History):
    # Serialize training and share the fitted result for identical candle series.
    with training:
        try:
            return cached_forecast(tuple(history.dates), tuple(history.closes))
        except ValueError as exc:
            raise HTTPException(422, "Invalid price history") from exc
