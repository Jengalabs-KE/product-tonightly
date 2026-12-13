# Own-data import worker: Python 3.12 + psycopg. Reads delivered files; never fetches anything.
# B27's pure code is mounted from services/vendor-import at /vendor (bin/run.sh) and put on the path.
FROM python:3.12-slim

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PYTHONPATH=/app:/vendor

COPY requirements.txt requirements-dev.txt ./
RUN pip install --no-cache-dir -r requirements-dev.txt

COPY tonightly_own ./tonightly_own
COPY pyproject.toml ./

ENTRYPOINT ["python", "-m", "tonightly_own"]
