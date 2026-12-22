# syntax=docker/dockerfile:1

# Image for @jdevel/switchyard-docs: the docs site (landing page included), an Angular
# build served by nginx, which also proxies /api/* to the API so the app keeps
# calling relative URLs. Build from the repository root:
#   docker build -f apps/docs/Dockerfile -t switchyard-docs .

ARG NODE_VERSION=26

FROM node:${NODE_VERSION}-slim AS build
# Node 25+ no longer bundles Corepack; it installs the pnpm pinned in package.json.
RUN npm install --global corepack@latest && corepack enable
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 NG_CLI_ANALYTICS=false
WORKDIR /repo

# Manifests first, so the dependency layer is reused until one of them changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/docs/package.json apps/docs/
COPY apps/web/package.json apps/web/
COPY packages/common/package.json packages/common/
RUN pnpm install --frozen-lockfile --filter "@jdevel/switchyard-docs..."

COPY packages/common packages/common
COPY apps/docs apps/docs
# Builds @jdevel/switchyard-common, then the docs site (production configuration).
RUN pnpm --filter "@jdevel/switchyard-docs..." run build

FROM nginx:1-alpine AS runtime
# The nginx image renders /etc/nginx/templates/*.template with these variables
# at startup. Railway sets PORT; API_URL is the API's base URL, no trailing slash.
# NGINX_ENTRYPOINT_LOCAL_RESOLVERS exposes the container's DNS servers as
# NGINX_LOCAL_RESOLVERS, so the API's hostname is looked up per request.
ENV PORT=8080 \
    API_URL=http://api:3000 \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
COPY apps/docs/nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /repo/apps/docs/dist/docs/browser /usr/share/nginx/html
EXPOSE 8080
