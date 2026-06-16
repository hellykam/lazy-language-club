# Multi-stage build: build SPA with Node, serve with Nginx

FROM node:20-alpine AS build
WORKDIR /app

# Build-time API/URLs (injected into Vite)
ARG VITE_API_BASE
ARG VITE_GPT_URL
ENV VITE_API_BASE=${VITE_API_BASE}
ENV VITE_GPT_URL=${VITE_GPT_URL}

# Install deps (paths relative to repository root context)
COPY frontend/package*.json ./
RUN npm ci || npm install

# Build
COPY frontend/ ./
RUN set -eux; \
  if [ -n "${VITE_API_BASE}" ]; then echo "VITE_API_BASE=${VITE_API_BASE}" >> .env.production; fi; \
  if [ -n "${VITE_GPT_URL}" ]; then echo "VITE_GPT_URL=${VITE_GPT_URL}" >> .env.production; fi
RUN npm run build

# Serve with nginx
FROM nginx:1.27-alpine AS runtime
COPY --from=build /app/dist/ /usr/share/nginx/html/
COPY --from=build /app/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
