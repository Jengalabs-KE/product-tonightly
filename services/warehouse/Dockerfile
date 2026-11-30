# Warehouse worker image: Python 3.12 + DuckDB. Exports, builds and publishes the warehouse.
FROM python:3.12-slim

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1

COPY requirements.txt requirements-dev.txt ./
RUN pip install --no-cache-dir -r requirements-dev.txt

# DuckDB's Postgres reader, installed at build time so runs need no network.
RUN python -c "import duckdb; c = duckdb.connect(); c.execute('INSTALL postgres')"

ENTRYPOINT ["python", "-m", "tonightly_warehouse"]
