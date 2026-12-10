# Data worker image: Python 3.12 + DuckDB. Runs the place imports.
FROM python:3.12-slim

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1

# pyosmium (reads OpenStreetMap extract files) needs the system expat library.
RUN apt-get update && apt-get install -y --no-install-recommends libexpat1 && rm -rf /var/lib/apt/lists/*

COPY requirements.txt requirements-dev.txt ./
RUN pip install --no-cache-dir -r requirements-dev.txt

# DuckDB extensions for reading the public Overture release on S3.
RUN python -c "import duckdb; c = duckdb.connect(); c.execute('INSTALL httpfs')"

COPY tonightly_ingest ./tonightly_ingest
COPY config ./config
COPY tests ./tests
COPY pyproject.toml ./

ENTRYPOINT ["python", "-m", "tonightly_ingest"]
