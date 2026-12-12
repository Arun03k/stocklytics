from fastapi.testclient import TestClient
from sqlalchemy import create_engine

from app.api import routes
from sqlalchemy.orm import sessionmaker
from app.main import app
from app.services.stock_service import feed_time
from src import worker

import pytest


@pytest.fixture
def client(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'test.db'}")
    monkeypatch.setattr("app.main.engine", engine)
    monkeypatch.setattr(routes, "SessionLocal", sessionmaker(bind=engine))
    monkeypatch.setattr(worker, "engine", engine)
    monkeypatch.setattr("app.services.cache.client", None)
    with TestClient(app) as test_client:
        yield test_client


def test_watchlist_and_history(client, monkeypatch):
    now = feed_time()
    monkeypatch.setattr(routes, "feed_time", lambda: now)
    response = client.get("/api/v1/stocks/", params={"symbols": "msft, aapl,MSFT"})
    assert response.status_code == 200
    quotes = response.json()
    assert [q["symbol"] for q in quotes] == ["MSFT", "AAPL"]
    quote = client.get("/api/v1/stocks/msft").json()
    assert quote == quotes[0]
    for timeframe, points in [("1d", 24), ("1w", 7), ("1m", 30)]:
        history = client.get("/api/v1/stocks/MSFT/history", params={"timeframe": timeframe}).json()
        candles = history["data"]
        assert history["company_name"] == quote["company_name"]
        assert len(candles) == points
        assert candles[-1]["close"] == quote["latest_price"]
        assert [c["timestamp"] for c in candles] == sorted(c["timestamp"] for c in candles)
        assert all(c["low"] <= min(c["open"], c["close"]) <= max(c["open"], c["close"]) <= c["high"] for c in candles)


def test_invalid_requests(client):
    assert client.get("/api/v1/stocks/UNKNOWN").status_code == 404
    assert client.get("/api/v1/stocks/?symbols=MSFT,UNKNOWN").status_code == 404
    assert client.get("/api/v1/stocks/AAPL/history?timeframe=invalid").status_code == 422


def test_recorded_samples_are_idempotent(client):
    now = feed_time()
    assert client.get("/api/v1/stocks/AAPL/samples").json() == []
    for timestamp in [now - 5, now, now]:
        worker.record(timestamp)
    samples = client.get("/api/v1/stocks/AAPL/samples").json()
    assert len(samples) == 2
    assert samples[0]["timestamp"] < samples[1]["timestamp"]
    assert client.get("/api/v1/stocks/AAPL/samples?limit=1").json() == samples[-1:]


def test_metrics_and_stream(client):
    assert client.get("/api/v1/health").json()["feed"] == "simulated"
    assert 'stocklytics_http_requests_total{method="GET",status="200"}' in client.get("/metrics").text
    with client.websocket_connect("/api/v1/ws/stocks") as socket:
        frame = socket.receive_json()
        assert frame["type"] == "quotes"
        assert {q["symbol"] for q in frame["data"]} == set(routes.SYMBOLS)
