# syntax=docker/dockerfile:1
# Build context is the repository root: docker build -f apps/web/Dockerfile --target runtime .

FROM oven/bun:1.4.4-slim AS build
WORKDIR /app
COPY package.json bun.lock ./
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/
RUN bun install --frozen-lockfile --filter @wikiguessr/web --ignore-scripts
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/web apps/web
WORKDIR /app/apps/web
RUN bun --bun vite build
# A packaging regression (a traced package missing a file) is a crash at boot, not at build:
# boot the server here so it fails the build instead of production.
RUN API_INTERNAL_URL=http://127.0.0.1:9 PORT=3999 bun .output/server/index.mjs & \
    for i in $(seq 1 30); do \
        bun -e "const r=await fetch('http://127.0.0.1:3999/robots.txt');process.exit(r.status===200?0:1)" 2>/dev/null && exit 0; \
        sleep 1; \
    done; \
    echo "web smoke test: /robots.txt did not answer 200" >&2; exit 1

FROM oven/bun:1.4.4-distroless AS runtime
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=build --chown=1000:1000 /app/apps/web/.output ./.output
USER 1000
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=15s --retries=3 \
    CMD ["bun", "-e", "const r=await fetch('http://127.0.0.1:'+(process.env.PORT??3000)+'/robots.txt');process.exit(r.ok?0:1)"]
CMD [".output/server/index.mjs"]
