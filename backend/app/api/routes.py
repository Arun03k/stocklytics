import asyncio
from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, Query, WebSocket, WebSocketDisconnect
from sqlalchemy import select
from starlette.concurrency import run_in_threadpool

from app.core.config import SYMBOLS
from app.db.session import SessionLocal
from app.models import QuoteSample
from app.models.schemas import Sample, StockHistoryResponse, StockQuote
from app.services.cache import latest_quote
from app.services.stock_service import Timeframe, feed_time, history

api_router = APIRouter()


def tracked(symbol: str) -> str:
    symbol = symbol.strip().upper()
    if symbol not in SYMBOLS:
        raise HTTPException(404, f"Symbol '{symbol}' is outside the watchlist")
    return symbol


@api_router.get("/stocks/")
def get_stocks(symbols: str | None = None) -> list[StockQuote]:
    watchlist = SYMBOLS if symbols is None else [tracked(s) for s in symbols.split(",")]
    now = feed_time()
    return [latest_quote(symbol, now) for symbol in dict.fromkeys(watchlist)]


@api_router.get("/stocks/{symbol}")
def get_stock(symbol: str) -> StockQuote:
    return latest_quote(tracked(symbol), feed_time())


@api_router.get("/stocks/{symbol}/history")
def get_history(symbol: str, timeframe: Timeframe = "1d") -> StockHistoryResponse:
    return history(tracked(symbol), timeframe, feed_time())


@api_router.get("/stocks/{symbol}/samples")
def get_samples(symbol: str, limit: int = Query(60, ge=1, le=500)) -> list[Sample]:
    query = select(QuoteSample).where(QuoteSample.symbol == tracked(symbol)).order_by(
        QuoteSample.observed_at.desc()
    ).limit(limit)
    with SessionLocal() as db:
        return [Sample(timestamp=datetime.fromtimestamp(row.observed_at, UTC),
                       price=row.price, volume=row.volume) for row in reversed(db.scalars(query).all())]


@api_router.websocket("/ws/stocks")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    try:
        while True:
            quotes = await run_in_threadpool(get_stocks)
            await websocket.send_json({"type": "quotes", "data": [q.model_dump(mode="json") for q in quotes]})
            await asyncio.sleep(5)
    except WebSocketDisconnect:
        pass


@api_router.get("/health")
def health_check():
    return {"status": "healthy", "service": "stocklytics-api", "feed": "simulated"}
