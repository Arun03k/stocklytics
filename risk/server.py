from datetime import date
from functools import lru_cache
from threading import Lock

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field, PositiveFloat

from forecast import forecast

app = FastAPI()
training = Lock()


class History(BaseModel):
    dates: list[date] = Field(max_length=2000)
    closes: list[PositiveFloat] = Field(max_length=2000)


@app.get("/health")
def health():
    return {"ready": True}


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
