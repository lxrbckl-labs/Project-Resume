# syntax=docker/dockerfile:1
# Build from the repository root:  docker build -f deploy/Dockerfile -t maiora .
# One image: the server, the built web app, and Chromium for PDF export.

FROM node:25-slim AS build
ENV CI=true
# better-sqlite3 falls back to a source build when no prebuilt binary matches this Node;
# the compiler stays in the build stage only.
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 make g++ \
 && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@10.30.2
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm build
# Self-contained server directory: dist + production dependencies only.
RUN pnpm --filter @maiora/server --prod --legacy deploy /out
# tsc does not copy the SQL migrations; the server build does. Fail the image if they are missing.
RUN ls /out/dist/db/migrations/0001_init.sql /repo/apps/web/dist/index.html
# The version shown in the app comes from the root package.json.
RUN node -e "const fs=require('fs');const p='/out/package.json';const j=JSON.parse(fs.readFileSync(p));j.version=require('/repo/package.json').version;fs.writeFileSync(p,JSON.stringify(j,null,2))"

FROM node:25-slim AS runtime
# Chromium prints the PDFs. The resume fonts ship with the app (@fontsource); these are system fallbacks.
RUN apt-get update \
 && apt-get install -y --no-install-recommends chromium fonts-liberation fonts-noto-core ca-certificates \
 && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/data \
    WEB_DIST=/app/web \
    CHROMIUM_PATH=/usr/bin/chromium
WORKDIR /app
COPY --from=build /out/ ./
COPY --from=build /repo/apps/web/dist ./web
# Operations tools (database snapshot, backup loop, restore). They run inside this image so they use the server's
# own SQLite build; the backup sidecar in deploy/docker-compose.yml is this image with a different entrypoint.
COPY deploy/tools/ ./tools/
RUN mkdir -p /data && chown 10001:10001 /data
USER 10001:10001
EXPOSE 3000
VOLUME /data
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# MAIORA_USERNAME and MAIORA_PASSWORD are required: the server refuses to start without them.
CMD ["node", "dist/index.js"]
