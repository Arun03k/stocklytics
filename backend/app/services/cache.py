from redis import Redis
from redis.exceptions import RedisError

from app.core.config import REDIS_URL
from app.models.schemas import StockQuote
from app.services.stock_service import quote


client = Redis.from_url(REDIS_URL, socket_connect_timeout=1, socket_timeout=1) if REDIS_URL else None


def latest_quote(symbol: str, timestamp: int) -> StockQuote:
    if client is None:
        return quote(symbol, timestamp)
    key = f"stocklytics:quote:{symbol}:{timestamp}"
    try:
        cached = client.get(key)
        if cached:
            return StockQuote.model_validate_json(cached)
        result = quote(symbol, timestamp)
        client.set(key, result.model_dump_json(), ex=10)
        return result
    except RedisError:
        # The feed is deterministic, so a cache outage can safely bypass Redis.
        return quote(symbol, timestamp)
