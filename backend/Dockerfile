FROM node:22-bookworm-slim AS build

WORKDIR /app/backend

COPY backend/package*.json ./
RUN npm ci

COPY backend/ ./
RUN npm run build
RUN npm prune --omit=dev

FROM node:22-bookworm-slim

ENV PYTHON_BIN=python3 \
    PYTHONUNBUFFERED=1 \
    MPLBACKEND=Agg

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       python3 python3-venv libexpat1 \
    && rm -rf /var/lib/apt/lists/*

RUN python3 -m venv /opt/venv

ENV PATH="/opt/venv/bin:$PATH"

COPY ml/requirements.lock.txt /tmp/requirements.txt

RUN pip install --no-cache-dir -r /tmp/requirements.txt

WORKDIR /app/backend

COPY --from=build /app/backend/node_modules ./node_modules
COPY --from=build /app/backend/dist ./dist
COPY backend/package*.json ./
COPY backend/docs ./docs
COPY backend/scripts ./scripts
COPY backend/migrations ./migrations
COPY ml/scripts /app/ml/scripts

RUN mkdir -p /app/private-uploads /app/private-analyses \
    && chown -R node:node /app

USER node

EXPOSE 3000

CMD ["node", "dist/server.js"]
