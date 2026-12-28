# Magic Eye ERP — Cloud SaaS Production Container
FROM node:22-bookworm-slim AS builder

WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
COPY backend/package.json backend/package-lock.json ./backend/
COPY vendor ./vendor

RUN npm ci && npm --prefix backend ci

COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS runtime

WORKDIR /app
ENV NODE_ENV=production
ENV SAAS_MODE=true
ENV SERVE_FRONTEND=true
ENV HOST=0.0.0.0
ENV PORT=5000
ENV SAAS_DATA_DIR=/data/saas

RUN useradd --create-home --shell /bin/bash magiceye && mkdir -p /data/saas/tenants && chown -R magiceye:magiceye /data/saas

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/shared ./shared
COPY --from=builder /app/desktop ./desktop
COPY --from=builder /app/build ./build
COPY --from=builder /app/backend ./backend
COPY --from=builder /app/node_modules ./node_modules

USER magiceye
EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:5000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "backend/server.js"]
