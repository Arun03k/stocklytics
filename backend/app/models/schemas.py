from datetime import datetime
from pydantic import BaseModel


class StockQuote(BaseModel):
    symbol: str
    company_name: str
    latest_price: float
    change: float
    change_percent: float
    volume: int
    avg_volume: int
    market_cap: int
    last_updated: datetime


class TimeSeriesData(BaseModel):
    timestamp: datetime
    open: float
    high: float
    low: float
    close: float
    volume: int


class StockHistoryResponse(BaseModel):
    symbol: str
    company_name: str
    data: list[TimeSeriesData]
    timeframe: str


class Sample(BaseModel):
    timestamp: datetime
    price: float
    volume: int
