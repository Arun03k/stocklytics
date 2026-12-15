FROM python:3.12-slim
WORKDIR /app
ENV OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY forecast.py server.py ./
USER 65534
CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "8100"]
