from time import perf_counter

from fastapi import Request, Response
from prometheus_client import CONTENT_TYPE_LATEST, Counter, Histogram, generate_latest

requests = Counter("stocklytics_http_requests", "Completed HTTP requests", ["method", "status"])
latency = Histogram("stocklytics_request_duration_seconds", "HTTP response latency in seconds")


async def record_request(request: Request, call_next):
    start = perf_counter()
    status = 500
    try:
        response = await call_next(request)
        status = response.status_code
        return response
    finally:
        requests.labels(request.method, str(status)).inc()
        latency.observe(perf_counter() - start)


def metrics() -> Response:
    return Response(generate_latest(), headers={"Content-Type": CONTENT_TYPE_LATEST})
