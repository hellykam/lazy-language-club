FROM node:20-alpine AS frontend_build
WORKDIR /frontend
COPY frontend/package*.json ./
RUN npm ci || npm install
COPY frontend/ ./
# Configure Vite build base and API base for same-origin deployment
ARG VITE_API_BASE=/api
ARG VITE_BASE=/static/
ENV VITE_API_BASE=${VITE_API_BASE}
ENV VITE_BASE=${VITE_BASE}
RUN sh -lc 'echo "VITE_API_BASE=${VITE_API_BASE}" > .env.production; echo "VITE_BASE=${VITE_BASE}" >> .env.production' || true
# The frontend imports GPT instruction markdown from backend/docs via a relative
# path ("../../../../backend/docs/*.md?raw"), which resolves to /backend/docs in
# this stage. Make those files available so the Vite build can resolve them.
COPY backend/docs /backend/docs
RUN npm run build

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# System deps (psycopg2, etc.)
RUN apt-get update \
 && apt-get install -y --no-install-recommends build-essential libpq-dev \
 && rm -rf /var/lib/apt/lists/*

# Install Python deps
COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

# Copy project
COPY backend/ /app/
# Add built frontend: copy assets to a dedicated static dir and index.html to templates
RUN mkdir -p /app/frontend_static /app/templates
COPY --from=frontend_build /frontend/dist/ /app/frontend_static/
RUN cp /app/frontend_static/index.html /app/templates/index.html || true

# Environment for Django
ENV DJANGO_SETTINGS_MODULE=llc_backend.prod \
    PORT=8080

# Collect static at build time so WhiteNoise can serve them on all machines
# Provide a temporary SECRET_KEY to satisfy prod settings; runtime will override via secrets
ENV SECRET_KEY=build-time-secret-key
RUN python manage.py collectstatic --noinput
# Clear the placeholder SECRET_KEY (must be provided via Fly secrets at runtime)
ENV SECRET_KEY=

# Default command: run DB migrations (creates tables + seeds languages), then
# start gunicorn. Bind to $PORT if the platform provides one (Render), else 8080.
# Exec form invoking sh -c so $PORT is expanded at runtime (single shell, no
# double-wrapping).
CMD ["sh", "-c", "python manage.py migrate --noinput && python manage.py ensure_admin && python manage.py seed_members && gunicorn llc_backend.wsgi:application --bind 0.0.0.0:${PORT:-8080} --workers 3"]
