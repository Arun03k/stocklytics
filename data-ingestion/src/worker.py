"""Record simulated feed snapshots using the same clock and schema as the API."""
import logging
from time import sleep

from sqlalchemy.dialects.postgresql import insert as postgres_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.exc import OperationalError

from app.core.config import INTERVAL, SYMBOLS
from app.db.session import engine
from app.models import Base, QuoteSample
from app.services.cache import latest_quote
from app.services.stock_service import feed_time

log = logging.getLogger(__name__)


def record(timestamp: int) -> None:
    rows = []
    for symbol in SYMBOLS:
        quote = latest_quote(symbol, timestamp)
        rows.append(dict(symbol=symbol, observed_at=timestamp, price=quote.latest_price, volume=quote.volume))
    insert = sqlite_insert if engine.dialect.name == "sqlite" else postgres_insert
    with engine.begin() as conn:
        conn.execute(insert(QuoteSample).values(rows).on_conflict_do_nothing(
            index_elements=["symbol", "observed_at"]))


def main():
    logging.basicConfig(level=logging.INFO)
    Base.metadata.create_all(engine)
    log.info("Recording %s every %d seconds", ", ".join(SYMBOLS), INTERVAL)
    try:
        while True:
            try:
                record(feed_time())
            except OperationalError:
                log.exception("Snapshot write failed. The worker will retry next cycle.")
            sleep(INTERVAL)
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
