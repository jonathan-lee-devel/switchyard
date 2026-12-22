# syntax=docker/dockerfile:1

# Image for @jdevel/switchyard-api. Build from the repository root:
#   docker build -f apps/api/Dockerfile -t switchyard-api .

ARG NODE_VERSION=26

FROM node:${NODE_VERSION}-slim AS base
# Node 25+ no longer bundles Corepack; it installs the pnpm pinned in package.json.
RUN npm install --global corepack@latest && corepack enable
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
WORKDIR /repo

FROM base AS build
# Manifests first, so the dependency layer is reused until one of them changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/docs/package.json apps/docs/
COPY apps/web/package.json apps/web/
COPY packages/common/package.json packages/common/
RUN pnpm install --frozen-lockfile --filter "@jdevel/switchyard-api..."

COPY packages/common packages/common
COPY apps/api apps/api
# Builds @jdevel/switchyard-common, then the API.
RUN pnpm --filter "@jdevel/switchyard-api..." run build
# A self-contained copy of the API with production dependencies only,
# @jdevel/switchyard-common included.
RUN pnpm --filter @jdevel/switchyard-api deploy --prod /out

FROM node:${NODE_VERSION}-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out/package.json ./
COPY --from=build --chown=node:node /out/node_modules ./node_modules
COPY --from=build --chown=node:node /out/dist ./dist
# SQL migrations, applied by the API on startup. dist/database looks for ../../drizzle.
COPY --from=build --chown=node:node /repo/apps/api/drizzle ./drizzle
USER node
# Railway sets PORT; 3000 is the API's default elsewhere.
ENV PORT=3000
EXPOSE 3000
CMD ["node", "dist/main.js"]
