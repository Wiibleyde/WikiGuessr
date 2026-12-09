# syntax=docker/dockerfile:1
# Build context is the repository root:
#   docker build -f apps/api/Dockerfile --target runtime .   (the API: one bundle + sharp + word vectors)
#   docker build -f apps/api/Dockerfile --target migrate .   (prisma migrate deploy, then exits)

FROM oven/bun:1.4.4-slim AS deps
WORKDIR /app
COPY package.json bun.lock ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/db/package.json packages/db/
COPY packages/shared/package.json packages/shared/
RUN bun install --frozen-lockfile --filter @wikiguessr/api --ignore-scripts

# French word vectors. Streams part of the fastText Common Crawl file (a few hundred MB) once:
# the layer stays cached until the script, the file format or the normalization changes.
FROM deps AS embeddings
COPY tsconfig.base.json ./
COPY packages/shared/src/normalize.ts packages/shared/src/
COPY apps/api/src/game/embeddings.ts apps/api/src/game/
COPY apps/api/scripts/build-embeddings.ts apps/api/scripts/
RUN cd apps/api && bun scripts/build-embeddings.ts --out /out/fr-embeddings.bin

FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/db packages/db
RUN cd packages/db && bun --bun prisma generate
COPY packages/shared packages/shared
COPY apps/api apps/api
# sharp ships a native addon: it stays outside the bundle and is installed on its own below.
RUN bun build apps/api/src/index.ts --target=bun --outdir=/out --external sharp

FROM oven/bun:1.4.4-slim AS native
WORKDIR /app
COPY --from=deps /app/apps/api/package.json /tmp/api.json
RUN version="$(bun -e 'console.log(require("/tmp/api.json").dependencies.sharp)')" \
    && printf '{"name":"native","private":true,"dependencies":{"sharp":"%s"}}' "$version" > package.json \
    && bun install --production --ignore-scripts

FROM oven/bun:1.4.4-slim AS migrate
ENV NODE_ENV=production
WORKDIR /app
RUN chown bun:bun /app
USER bun
COPY --from=deps /app/packages/db/package.json /tmp/db.json
RUN version="$(bun -e 'console.log(require("/tmp/db.json").devDependencies.prisma)')" \
    && printf '{"name":"migrate","private":true,"dependencies":{"prisma":"%s"}}' "$version" > package.json \
    && bun install --production --omit=peer --ignore-scripts
COPY --chown=bun:bun packages/db/prisma prisma
COPY --chown=bun:bun packages/db/prisma.config.ts ./
CMD ["bun", "--bun", "prisma", "migrate", "deploy"]

# Slim, not distroless: sharp's prebuilt libvips links against libstdc++.
FROM oven/bun:1.4.4-slim AS runtime
ENV NODE_ENV=production PORT=3001 EMBEDDINGS_PATH=/app/data/fr-embeddings.bin
WORKDIR /app
COPY --from=native --chown=1000:1000 /app/node_modules ./node_modules
COPY --from=embeddings --chown=1000:1000 /out/fr-embeddings.bin ./data/fr-embeddings.bin
COPY --from=build --chown=1000:1000 /out/ ./
USER 1000
EXPOSE 3001
HEALTHCHECK --interval=15s --timeout=3s --start-period=60s --retries=3 \
    CMD ["bun", "-e", "const r=await fetch('http://127.0.0.1:'+(process.env.PORT??3001)+'/api/ready');process.exit(r.ok?0:1)"]
CMD ["bun", "index.js"]
