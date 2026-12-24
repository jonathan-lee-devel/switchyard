# Switchyard

![The Switchyard landing page: "Ship it. Wave by wave." beside a rollout panel that shows a feature reaching staff, beta users and 40% of everyone](docs/images/landing-desktop.png)

**Free, open-source, self-hosted release control.** Switchyard covers feature flags, gradual rollouts and A/B tests. Its Angular SDK gives you each flag as a signal and keeps it current over server-sent events (SSE), so flipping a kill switch updates every open tab instantly. There are no paid plans: you run it on your own infrastructure, under the [MIT License](LICENSE).

> **Status: early development.** So far the repository contains the docs site's landing page, the shell of the admin portal and the API's health check. The flag service, the SSE stream and the Angular SDK described below are being built.

## What it's for

- **Feature flags.** Merge unfinished work behind a flag and turn it on when it's ready, targeting by user, team or region.
- **Gradual rollouts.** Release in waves from 1% to 10%, 25% and up. Sticky bucketing keeps each user in the same wave as the rollout widens.
- **A/B testing.** Split traffic between variants, read the variant as a signal, and ship the winner to everyone.
- **Kill switch.** Turn a flag off and the change streams over SSE to every connected client, with no polling, reload or redeploy.

The rollout panel on the landing page is a working demo of the kill switch. Press it and every audience drops to 0%; press **Resume** to bring the rollout back.

<p align="center">
  <img src="docs/images/kill-switch-live.png" width="420" alt="The rollout live: staff and beta at 100% and everyone at 40%, with a red Kill switch button" />
  &nbsp;
  <img src="docs/images/kill-switch-killed.png" width="420" alt="After the kill switch: every audience at 0%, the status reads Killed and the button reads Resume" />
</p>

### Flags as signals (planned API)

The landing page shows the Angular SDK as it's intended to work. `flag()` and `variant()` return read-only signals that the SDK updates from the server's SSE stream:

```ts
export class CheckoutComponent {
  private readonly sy = inject(Switchyard);

  // Signal<boolean>, updated live over SSE
  readonly newCheckout = this.sy.flag('new-checkout-flow');

  // Signal<'a' | 'b'>, the A/B variant for this user
  readonly cta = this.sy.variant('cta-copy');
  readonly ctaLabel = computed(() => (this.cta() === 'b' ? 'Ship it' : 'Continue'));
}
```

The API the SDK will call exists. One instance serves any number of **projects**, and each has its own environments, flags and SDK keys. A new project starts with development, staging and production. The admin API keeps everything under `/api/projects/:project`.

A project also lists its **user attributes**: what its app knows about each user, such as a JWT claim or a profile field. Its flags can only target and bucket by those, so a misspelt attribute is refused rather than quietly matching nobody. A new project starts with `userId`. The API stores the list alone: users' own values stay in the app.

An app connects with an **SDK key**, `sysdk_<id>_<secret>`, which belongs to one environment of one project and reads only that environment's flags. Admins issue and revoke keys with `POST` and `DELETE` on `/api/projects/:project/environments/:environment/sdk-keys`. SDK keys ship inside apps, so they are public: the admin can see a key again at any time, and a key opens only the SDK routes, never the admin API. The key goes in `Authorization: Bearer`, so the SDK reads the stream with `fetch`, as the browser's `EventSource` cannot send that header.

- `GET /api/sdk/v1/flags` answers a `FlagSnapshotDto`: every flag's config in the key's environment, for an app to start with. The project and environment come from the key, never the URL.
- `GET /api/sdk/v1/stream` sends server-sent events. It opens with a `snapshot` event holding the same, sends a `flag` event with a flag's new config each time one changes, and a keep-alive comment every 25 seconds. A client that reconnects gets a fresh snapshot. Revoking the key or deleting its environment or project ends the stream, and a reconnect then answers 401.

Any site may call these routes (CORS), and each address may make 600 requests a minute to each. The event shapes are `FlagSnapshotDto` and `FlagConfigDto` in `@jdevel/switchyard-common`. A config carries what an app needs to evaluate the flag, targeting rules included, so anyone with the key can see them.

To try it, sign in as the admin from `apps/api/.env`, create a project and issue a key:

```sh
curl -c cookies.txt -H 'content-type: application/json' \
  -d '{"email":"admin@example.com","password":"…"}' http://localhost:3000/api/auth/sign-in
curl -b cookies.txt -H 'content-type: application/json' \
  -d '{"key":"demo","name":"Demo"}' http://localhost:3000/api/projects
curl -b cookies.txt -H 'content-type: application/json' \
  -d '{"name":"Local test"}' http://localhost:3000/api/projects/demo/environments/production/sdk-keys
```

Then use the `key` it answers:

```sh
curl http://localhost:3000/api/sdk/v1/flags -H 'Authorization: Bearer sysdk_…'
curl -N http://localhost:3000/api/sdk/v1/stream -H 'Authorization: Bearer sysdk_…'
```

### On a phone

Both the docs site and the admin portal are dark only. On small screens the docs site's navigation becomes a full-screen menu, which you can move through with the arrow keys and close with Esc.

<p align="center">
  <img src="docs/images/landing-mobile.png" width="260" alt="The landing page on a phone: the headline, introduction and buttons stacked in one column" />
  &nbsp;
  <img src="docs/images/landing-mobile-menu.png" width="260" alt="The mobile menu: Features, Self-host, Docs, Changelog and GitHub in large type" />
</p>

## Repository layout

Turborepo monorepo managed with pnpm workspaces.

| Path              | Package                     | What it is                                                       |
| ----------------- | --------------------------- | ---------------------------------------------------------------- |
| `apps/web`        | `@jdevel/switchyard-web`    | Angular 22 admin portal for a self-hosted instance (port 4200)   |
| `apps/docs`       | `@jdevel/switchyard-docs`   | Angular 22 docs site, with the landing page at `/` (port 4300)   |
| `apps/api`        | `@jdevel/switchyard-api`    | NestJS 12 HTTP API (port 3000, all routes under `/api`)          |
| `packages/common` | `@jdevel/switchyard-common` | Shared request/response DTOs and domain types, used by every app |

## Requirements

- Node.js 24+
- pnpm 12 (`corepack enable` picks up the version pinned in `package.json`)
- Docker, for the local Postgres that `pnpm dev` starts (or a Postgres of your own)

## Getting started

```sh
pnpm install
pnpm dev
```

The API needs Postgres. Before it starts, `pnpm dev` runs the one in `docker-compose.yml` (on localhost:5432), so have Docker running. Without `DATABASE_URL` the API uses that database in development. To use another Postgres, copy `apps/api/.env.example` to `apps/api/.env` and change `DATABASE_URL`; `pnpm dev` then leaves Docker alone. In production (`NODE_ENV=production`, as in the API image) `DATABASE_URL` is required.

`pnpm dev` builds `@jdevel/switchyard-common` once, then runs these side by side:

- `tsc --watch` for `packages/common`
- `nest start --watch` for the API on http://localhost:3000
- `ng serve` for the admin portal on http://localhost:4200
- `ng serve` for the docs site on http://localhost:4300

The API applies pending database migrations when it starts, so a fresh database needs no setup step. After changing `apps/api/src/database/schema.ts`, run `pnpm --filter @jdevel/switchyard-api db:generate` to write the migration into `apps/api/drizzle`, and commit it. The unit and e2e tests run against PGlite, an in-process Postgres, so they need no database.

Both Angular dev servers proxy `/api/*` to the API (each app's `proxy.conf.json`), so the apps call relative URLs such as `/api/health` and need no CORS setup in development.

## Commands

Run from the repo root. Turborepo runs the task in every package that defines it, in dependency order, and caches the results.

| Command          | Does                                                                        |
| ---------------- | --------------------------------------------------------------------------- |
| `pnpm dev`       | Watch mode for every package                                                |
| `pnpm build`     | Production build of everything                                              |
| `pnpm test`      | Unit tests (Vitest) in every package                                        |
| `pnpm test:cov`  | Unit tests with V8 coverage, written to each package's `coverage/`          |
| `pnpm test:e2e`  | API end-to-end tests (Vitest + supertest)                                   |
| `pnpm lint`      | Type-aware oxlint in every package (`lint:fix` applies autofixes)           |
| `pnpm typecheck` | Type-check every package without emitting                                   |
| `pnpm format`    | Prettier over the whole repo (`format:check` to verify)                     |
| `pnpm check`     | Everything CI should run: format check, lint, typecheck, unit and e2e tests |
| `pnpm clean`     | Remove build output and caches                                              |

To target one package: `pnpm turbo run build --filter=@jdevel/switchyard-api`, or `pnpm --filter @jdevel/switchyard-web <script>`.

## Project standards

- **Testing: Vitest**, in every package, with globals on. The two Angular apps run it through Angular's `ng test` builder; the Node packages use a `vitest.config.ts`. No Jest or Karma: lint rejects Jest imports.
- **Linting: oxlint**, type-aware, in every package. Shared rules are in the root `.oxlintrc.json`, and each package's `.oxlintrc.json` extends it. Warnings fail the build. No ESLint.
- **Formatting: Prettier**, from the root config.
- **One version per tool**, pinned in the `catalog:` block of `pnpm-workspace.yaml`.

[`AGENTS.md`](./AGENTS.md) has the full rules, including what a new package needs.

## The admin portal

`apps/web` is where you manage a self-hosted instance: a sidebar with Overview, Flags, Environments, SDK keys and Settings, breadcrumbs, and the instance's API status, polled every 30 seconds. The overview reads out the API's status and uptime and links to the setup steps.

**Flags** is working: it lists flags per environment, with search, a strategy filter and on/off switches, and opens dialogs to create a flag, set up a gradual rollout, run an A/B test, edit targeting rules and pull the kill switch. It talks to the API through `FLAGS_API` (`HttpFlagsApi`); tests swap in the in-memory `FakeFlagsApi` with `provideFakeFlagsApi()`. Environments, SDK keys and Settings still show empty states whose actions stay disabled until the API can manage them.

It uses the docs site's colours and fonts (Hanken Grotesk, and Geist Mono for keys and code), laid out for a working tool. Below 900px the sidebar becomes a drawer behind a menu button. The design is the "Admin Portal" page of the Switchyard design file.

## Adding dependencies

```sh
pnpm --filter @jdevel/switchyard-api add @nestjs/config
pnpm --filter @jdevel/switchyard-web add some-lib   # admin portal
pnpm --filter @jdevel/switchyard-docs add some-lib  # docs site
```

Versions used by more than one package (Vitest, oxlint, TypeScript, RxJS, Prettier and others) are pinned once in the `catalog:` block of `pnpm-workspace.yaml`; reference them as `"catalog:"` in a package's `package.json`.

## The shared `@jdevel/switchyard-common` package

`packages/common` holds the contract between web and API: TypeScript interfaces for request and response bodies, plus small framework-free helpers and `as const` value sets. It has no runtime dependencies, so it is safe to bundle into the browser.

- It is compiled to ESM in `packages/common/dist` and consumed through its `exports` map; Turborepo builds it before any task that depends on it.
- Add a new DTO in a feature folder (e.g. `src/orders/create-order-request.dto.ts`) and re-export it from `src/index.ts`.
- Imports inside the package end in `.js` (Node ESM resolution).
- Keep it free of Angular, NestJS and decorator-based libraries. For request validation, a Standard Schema library (e.g. Zod) defined here can drive both NestJS's `StandardSchemaValidationPipe` and the admin portal's forms, with the DTO type inferred from the schema.

`GET /api/health` is the worked example: `HealthResponseDto` is defined in common, returned by `apps/api/src/health`, and rendered by both Angular apps: in the docs site's footer (`apps/docs/src/app/api-status`) and in the admin portal's sidebar and overview (`apps/web/src/app/health`).

## Deploying with Docker

[`compose.production.yml`](compose.production.yml) runs a whole instance: Postgres, the API and the admin portal. Put its secrets in `.env` at the repository root, which git ignores:

```sh
# Letters and digits only, as it goes into a URL. For example, from: openssl rand -hex 24
POSTGRES_PASSWORD=…
# The first admin. The password needs 12 characters or more.
ADMIN_EMAIL=you@example.com
ADMIN_PASSWORD='…'
```

Then build the images and start it:

```sh
docker compose -f compose.production.yml up -d --build
# admin portal: http://localhost:8080
```

**Sign-in needs HTTPS** everywhere but localhost: the session cookie is marked `Secure`, so over plain HTTP browsers drop it. The compose file therefore publishes the admin portal on localhost only, for a reverse proxy that ends TLS on the same machine. The docs site's [self-hosting page](https://switchyard.jonathanlee.io/docs/self-hosting) covers that, every environment variable, upgrades and backups.

### The images

Each app has its own image, built with the repository root as the context so it can include `@jdevel/switchyard-common`:

```sh
docker build -f apps/api/Dockerfile -t switchyard-api .
docker build -f apps/web/Dockerfile -t switchyard-web .
docker build -f apps/docs/Dockerfile -t switchyard-docs .
```

- **API** (`apps/api/Dockerfile`): the compiled NestJS app on `node:26-slim` with production dependencies only, running as the `node` user. It listens on `PORT` (default `3000`); `GET /api/health` is its health check. It needs `DATABASE_URL` pointing at Postgres, and migrates that database on startup. Every route but the health check needs a signed-in admin (a session cookie, from `POST /api/auth/sign-in`). On first start, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (12 characters or more) to create the first admin; once an account exists they are ignored. Requests are rate-limited per client address: 120 a minute on each route, and 5 sign-ins a minute, after which that client waits five minutes. Behind proxies, set `TRUST_PROXY` (below) so the API sees each client's address rather than the proxy's.
- **Web** (`apps/web/Dockerfile`) and **Docs** (`apps/docs/Dockerfile`): each app's production Angular build served by nginx on `PORT` (default `8080`). Like the dev servers, nginx proxies `/api/*` to the API, so the apps keep calling relative URLs and need no CORS. Set `API_URL` to the API's base URL with no trailing slash (default `http://api:3000`). The proxy doesn't buffer, so server-sent events stream through.

To try them together locally:

```sh
docker network create switchyard
docker run -d --network switchyard --network-alias postgres -e POSTGRES_USER=switchyard \
  -e POSTGRES_PASSWORD=switchyard postgres:17
docker run -d --network switchyard --network-alias api \
  -e DATABASE_URL=postgres://switchyard:switchyard@postgres:5432/switchyard \
  -e ADMIN_EMAIL=you@example.com -e ADMIN_PASSWORD='a long password' switchyard-api
docker run -d --network switchyard -p 8080:8080 switchyard-web
docker run -d --network switchyard -p 8081:8080 switchyard-docs
# admin portal: http://localhost:8080, docs site: http://localhost:8081
```

### Railway

Deploy the three apps as three services from this repository, in one Railway project, plus a Postgres database (**New → Database → PostgreSQL**). Leave **Root Directory** empty on each, because each build needs the whole repo. Set these on each service:

| Setting                      | API                                                                         | Web (admin portal)              | Docs                             |
| ---------------------------- | --------------------------------------------------------------------------- | ------------------------------- | -------------------------------- |
| `RAILWAY_DOCKERFILE_PATH`    | `apps/api/Dockerfile`                                                       | `apps/web/Dockerfile`           | `apps/docs/Dockerfile`           |
| Other variables              | `PORT=8080`, `DATABASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `TRUST_PROXY` | `API_URL` (below)               | `API_URL` (below)                |
| Custom build / start command | none                                                                        | none                            | none                             |
| Healthcheck path             | `/api/health`                                                               | `/`                             | `/`                              |
| Watch paths                  | `/apps/api/**`, plus the shared                                             | `/apps/web/**`, plus the shared | `/apps/docs/**`, plus the shared |
| Public domain                | not needed                                                                  | generate one, and restrict it   | generate one                     |

- **Dockerfile path.** `RAILWAY_DOCKERFILE_PATH` is a service variable. Setting it makes Railway build that Dockerfile instead of using Railpack.
- **No custom commands.** When Railway imports a monorepo it may fill in pnpm build and start commands for each service. Clear them: a start command replaces the image's own command, and the web and docs images run nginx, not pnpm.
- **`API_URL`.** Set it on the web and docs services to the API's private address, `http://${{api.RAILWAY_PRIVATE_DOMAIN}}:${{api.PORT}}`, replacing `api` with the API service's name. If that name contains characters such as `@` or `/`, use the literal hostname from the API service's private networking settings instead, for example `http://switchyardapi.railway.internal:8080`. The port must match the API's `PORT`, or nginx answers every `/api` request with 502.
- **`DATABASE_URL`.** Set it on the API service to `${{Postgres.DATABASE_URL}}`, replacing `Postgres` with the database service's name. That address uses Railway's private network.
- **Watch paths.** Besides each app's folder, add the shared paths to every service: `/packages/common/**`, `/package.json`, `/pnpm-lock.yaml`, `/pnpm-workspace.yaml` and `/.dockerignore`. A push then rebuilds only the services it affects, and a change to `packages/common` or the lockfile rebuilds all three.
- **`ADMIN_EMAIL` and `ADMIN_PASSWORD`.** Set them on the API service before its first start with sign-in: they create the first admin, and are ignored once an account exists. You can delete them after that.
- **`TRUST_PROXY`.** Set it on the API service to `loopback, linklocal, uniquelocal, 100.64.0.0/10`. Railway's edge reaches services from `100.64.0.0/10` and the private network uses unique-local IPv6, so the API then reads the client's address from `X-Forwarded-For` whether a request comes through the web or docs nginx or straight to the API. Without it, every visitor of the admin counts as nginx, and they share one set of rate limits.
- **Sign-in.** The admin portal opens on `/sign-in` until you sign in with that account. The session is a cookie on the admin's own domain, which nginx forwards to the API, so the API needs no public domain for it.

The API needs no public domain, since only the web and docs services call it.

## License

Switchyard is free and open source under the [MIT License](LICENSE).
