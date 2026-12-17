FROM node:24-slim AS client
WORKDIR /client
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build
FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd -m studio && mkdir /data && chown studio /data
COPY backend backend
COPY sdk sdk
COPY test-lab test-lab
COPY --from=client /client/dist frontend/dist
USER studio
ENV SUDARSHANA_MODE=production SUD_DB=/data/sudarshana.production.db
CMD ["python","-m","backend.main"]
