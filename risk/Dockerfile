FROM python:3.12-slim AS server
WORKDIR /app
ENV OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY download_model.py ./
RUN python download_model.py
COPY *.py ./
USER 65534

FROM server AS vercel
EXPOSE 80
CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "80"]

FROM server AS local
CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "8100"]
