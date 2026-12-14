# syntax=docker/dockerfile:1
FROM node:22-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070

ARG APP_COMMIT_SHA=
ARG APP_GIT_BRANCH=
ARG APP_VERSION=unknown
ARG APP_WORKTREE_DIRTY=unknown

# Sprawdź obraz bazowy przed kosztownym pobieraniem pakietów.
RUN node --version && getent passwd node >/dev/null

# Instalacja bibliotek systemowych i PostgreSQL 18 client wymaganych przez runtime.
RUN apt-get update && apt-get install -y \
    ca-certificates curl gnupg openssl sed unzip \
    libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 \
    libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2 \
    libpango-1.0-0 libcairo2 libglib2.0-0 fonts-liberation \
    && install -d /usr/share/postgresql-common/pgdg \
    && curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc | gpg --dearmor -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.gpg \
    && . /etc/os-release \
    && echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.gpg] https://apt.postgresql.org/pub/repos/apt ${VERSION_CODENAME}-pgdg main" > /etc/apt/sources.list.d/pgdg.list \
    && apt-get update \
    && apt-get install -y postgresql-client-18 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./

# Cache Puppeteera pod /app (nie w HOME roota) — runtime działa jako USER node
# i inaczej nie widzi binarki Chromium pobranej przez npm ci (PDF 500).
ENV PUPPETEER_CACHE_DIR=/app/.cache/puppeteer

# Instalujemy wszystkie zależności
RUN npm ci --no-audit --no-fund

# Jawnie instalujemy wersję Chrome for Testing zgodną z lokalnym Puppeteer.
# Nie polegamy na uruchomieniu postinstall przez npm (może być wyłączone polityką).
RUN rm -rf /app/.cache/puppeteer/chrome && \
    ./node_modules/.bin/puppeteer browsers install chrome && \
    chown -R node:node /app/.cache/puppeteer

COPY tsconfig.json prisma.config.ts server.ts VERSION LICENSE THIRD-PARTY-NOTICES.md ./
COPY src/ ./src/
COPY public/ ./public/
COPY prisma/ ./prisma/
COPY scripts/ ./scripts/
COPY data/seed_preco.json data/seed_rury.json data/seed_studnie.json data/seed_lubricant.json ./data/
COPY data/pricelists/active-pricelists.json ./data/pricelists/

# Odczytujemy tylko metadane HEAD z kontekstu; .git nie trafia do warstwy obrazu.
RUN --mount=type=bind,target=/tmp/build-context,ro \
    node scripts/docker-build-commit.cjs /tmp/build-context/.git /app/docker-commit.sha --allow-source-archive

# Build potrzebuje URL ze względu na prisma.config.ts; to syntaktyczny adres
# bez sekretu i nie jest utrwalany w obrazie. Runtime wymaga DATABASE_URL z Compose.
RUN DATABASE_URL='postgresql://sok_build:sok_build@127.0.0.1:5432/sok_build?schema=public' npm run build && \
    npm run minify:css

# `npm run build` compiles the PostgreSQL Prisma client into dist/generated/prisma-postgres.

# NIE uruchamiamy npm prune --production - devDeps (ts-node, Prisma CLI)
# są potrzebne w jednorazowym db-bootstrap Compose przed startem aplikacji.

# Dane PostgreSQL i backupy mają odrębne named volumes w Compose.
RUN mkdir -p /app/data/backups && \
    chown -R node:node /app/data

# Skrypt startowy (naprawa znaków końca linii i uprawnienia)
RUN sed -i 's/\r$//' ./scripts/docker-entrypoint.sh ./scripts/docker-db-bootstrap.sh && \
    chmod +x ./scripts/docker-entrypoint.sh ./scripts/docker-db-bootstrap.sh

ENV NODE_ENV=production
ENV PORT=10000
ENV HOST=0.0.0.0
ENV APP_COMMIT_SHA=${APP_COMMIT_SHA}
ENV APP_GIT_BRANCH=${APP_GIT_BRANCH}
LABEL org.opencontainers.image.version=${APP_VERSION} \
    org.opencontainers.image.revision=${APP_COMMIT_SHA} \
    com.sok.build.worktree-dirty=${APP_WORKTREE_DIRTY}
# Secure cookie wymagane za reverse proxy (HTTPS zakończony poza kontenerem)
ENV COOKIE_SECURE=true

EXPOSE 10000

# Uruchomienie jako nie-root (node z obrazu node:22-slim).
# Migracje, seed i serwer działają jako node; dane PostgreSQL zapisuje kontener DB.
USER node

HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
    CMD node -e "require('http').get('http://localhost:10000/health/ready', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

ENTRYPOINT ["/app/scripts/docker-entrypoint.sh"]


