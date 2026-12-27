FROM node:22-slim AS web
WORKDIR /src
COPY package*.json ./
RUN npm ci
COPY vite.config.mjs ./
COPY frontend/ frontend/
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd -m civic && mkdir data && chown civic data
COPY --from=web /src/dist dist
COPY backend/ backend/
USER civic
CMD ["sh","-c","exec uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
