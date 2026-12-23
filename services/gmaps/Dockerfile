# The Google Maps reader's image: Python, psycopg and a headless Chromium (Playwright, Apache-2.0).
# It holds dependencies only; the code is mounted read-only at /repo (bin/run.sh), because the job
# reuses services/discovery, services/vendor-import and services/ingest.
FROM python:3.12-slim

ENV PLAYWRIGHT_BROWSERS_PATH=/opt/browsers PYTHONDONTWRITEBYTECODE=1
# libatomic1: Playwright's bundled node needs it, and the slim image lacks it.
RUN apt-get update && apt-get install -y --no-install-recommends libatomic1 \
 && pip install --no-cache-dir "playwright==1.66.1" "psycopg[binary]==3.3.9" \
 && playwright install --with-deps --only-shell chromium \
 && useradd --create-home --uid 1001 reader

# Not root: Chromium's sandbox stays on.
USER reader
WORKDIR /repo/services/gmaps
ENTRYPOINT ["python", "-m", "tonightly_gmaps"]
