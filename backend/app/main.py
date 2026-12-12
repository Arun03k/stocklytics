from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import api_router
from app.core.config import API_V1_STR, CORS_ORIGINS
from app.db.session import engine
from app.models import Base
from app.services.cache import client
from app.services.metrics import metrics, record_request


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(engine)
    try:
        yield
    finally:
        if client is not None:
            client.close()
        engine.dispose()


def create_app() -> FastAPI:
    app = FastAPI(title="Stocklytics", description="Simulated stock quotes, candles and recorded observations.",
                  version="1.0.0", openapi_url=f"{API_V1_STR}/openapi.json", lifespan=lifespan)
    app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS, allow_methods=["GET"])
    app.middleware("http")(record_request)
    app.include_router(api_router, prefix=API_V1_STR)
    app.add_api_route("/metrics", metrics, include_in_schema=False)
    return app


app = create_app()
