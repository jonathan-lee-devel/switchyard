# Switchyard

Turborepo monorepo managed with pnpm workspaces.

| Path              | Package              | What it is                                                       |
| ----------------- | -------------------- | ---------------------------------------------------------------- |
| `apps/web`        | `@switchyard/web`    | Angular 22 SPA (port 4200)                                       |
| `apps/api`        | `@switchyard/api`    | NestJS 12 HTTP API (port 3000, all routes under `/api`)          |
| `packages/common` | `@switchyard/common` | Shared request/response DTOs and domain types, used by both apps |

## Requirements

- Node.js 24+
- pnpm 12 (`corepack enable` picks up the version pinned in `package.json`)

## Getting started

```sh
pnpm install
pnpm dev
```

`pnpm dev` builds `@switchyard/common` once, then runs these side by side:

- `tsc --watch` for `packages/common`
- `nest start --watch` for the API on http://localhost:3000
- `ng serve` for the web app on http://localhost:4200

The Angular dev server proxies `/api/*` to the API (`apps/web/proxy.conf.json`), so the web app calls relative URLs such as `/api/health` and needs no CORS setup in development.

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

To target one package: `pnpm turbo run build --filter=@switchyard/api`, or `pnpm --filter @switchyard/web <script>`.

## Project standards

- **Testing: Vitest**, in every package, with globals on. The web app runs it through Angular's `ng test` builder; the Node packages use a `vitest.config.ts`. No Jest or Karma: lint rejects Jest imports.
- **Linting: oxlint**, type-aware, in every package. Shared rules are in the root `.oxlintrc.json`, and each package's `.oxlintrc.json` extends it. Warnings fail the build. No ESLint.
- **Formatting: Prettier**, from the root config.
- **One version per tool**, pinned in the `catalog:` block of `pnpm-workspace.yaml`.

[`AGENTS.md`](./AGENTS.md) has the full rules, including what a new package needs.

## Adding dependencies

```sh
pnpm --filter @switchyard/api add @nestjs/config
pnpm --filter @switchyard/web add some-lib
```

Versions used by more than one package (Vitest, oxlint, TypeScript, RxJS, Prettier and others) are pinned once in the `catalog:` block of `pnpm-workspace.yaml`; reference them as `"catalog:"` in a package's `package.json`.

## The shared `@switchyard/common` package

`packages/common` holds the contract between web and API: TypeScript interfaces for request and response bodies, plus small framework-free helpers and `as const` value sets. It has no runtime dependencies, so it is safe to bundle into the browser.

- It is compiled to ESM in `packages/common/dist` and consumed through its `exports` map; Turborepo builds it before any task that depends on it.
- Add a new DTO in a feature folder (e.g. `src/orders/create-order-request.dto.ts`) and re-export it from `src/index.ts`.
- Imports inside the package end in `.js` (Node ESM resolution).
- Keep it free of Angular, NestJS and decorator-based libraries. For request validation, a Standard Schema library (e.g. Zod) defined here can drive both NestJS's `StandardSchemaValidationPipe` and the web app's forms, with the DTO type inferred from the schema.

`GET /api/health` is the worked example: `HealthResponseDto` is defined in common, returned by `apps/api/src/health`, and rendered by `apps/web/src/app/api-status` in the web app's footer.

## License

Switchyard is free and open source under the [MIT License](LICENSE).
