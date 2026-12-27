FROM node:22-slim AS web
WORKDIR /src
COPY package*.json ./
RUN npm ci
COPY City.jsx index.html Dashboard.jsx metrics.js sandbox.js app.jsx style.css vite.config.mjs ./
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd -m civic && mkdir data && chown civic data
COPY --from=web /src/dist dist
COPY engine.py accounts.py main.py ./
USER civic
CMD ["sh","-c","exec uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000}"]
