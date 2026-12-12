"""Settings shared by the API and snapshot worker."""
import os


def items(name: str, default: str) -> list[str]:
    return [item.strip() for item in os.getenv(name, default).split(",") if item.strip()]


API_V1_STR = "/api/v1"
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./stocklytics.db")
REDIS_URL = os.getenv("REDIS_URL")
CORS_ORIGINS = items("BACKEND_CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
SYMBOLS = list(dict.fromkeys(s.upper() for s in items("SYMBOLS", "AAPL,GOOGL,MSFT,TSLA,AMZN")))
INTERVAL = int(os.getenv("INGESTION_INTERVAL_SECONDS", "5"))
if not 1 <= INTERVAL <= 3600:
    raise ValueError("INGESTION_INTERVAL_SECONDS must be between 1 and 3600")
