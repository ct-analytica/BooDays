# ─── stage 1: build the static web bundle ────────────────────────────────────
# Expo is only ever a build-time tool. Nothing from this stage except dist/
# reaches the runtime image, so no Expo code runs on the server.
FROM node:22-slim AS web
WORKDIR /build

# Debian/glibc base so sharp and better-sqlite3 can use published prebuilds
# instead of compiling (musl/alpine would force a full toolchain build).
COPY package.json package-lock.json ./
# `npm ci` for reproducible builds: it installs exactly what the lockfile
# pins and fails loudly if the lockfile and package.json disagree.
RUN npm ci --no-audit --no-fund

COPY . .
# Writes PWA icons into public/, which `expo export` then copies into dist/.
RUN node generate-icon.js \
 && npx expo export --platform web \
 && test -f dist/index.html \
 && test -f dist/manifest.json \
 && test -f dist/sw.js

# ─── stage 2: production server dependencies ─────────────────────────────────
FROM node:22-slim AS deps
WORKDIR /deps

# Fallback toolchain in case a better-sqlite3 prebuild is unavailable. Confined
# to this stage, so it never ships.
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 make g++ \
 && rm -rf /var/lib/apt/lists/*

# `npm ci` against a committed lockfile, matching the client stage above.
# `npm install` re-resolved the carets on every build, so two images built from
# the same commit could ship different server dependency trees — on the code
# that actually faces the network.
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# ─── stage 3: runtime ────────────────────────────────────────────────────────
FROM node:22-slim AS runtime

RUN apt-get update \
 && apt-get install -y --no-install-recommends tzdata \
 && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production \
    TZ=America/New_York \
    PORT=8080 \
    DB_PATH=/data/boodays.db

WORKDIR /app

COPY server/ ./server/
# The server imports ../shared/time.js, so the shared module must ship too.
COPY shared/ ./shared/
COPY --from=deps /deps/node_modules ./server/node_modules
COPY --from=web /build/dist ./dist

# server/index.js resolves the web build as ../dist relative to itself.
RUN mkdir -p /data && chown -R node:node /app /data
USER node

EXPOSE 8080
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/index.js"]
