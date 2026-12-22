# AGENTS.md

Switchyard is a Turborepo + pnpm monorepo: `apps/web` (Angular 22 admin portal for a self-hosted instance), `apps/docs` (Angular 22 docs site, landing page at `/`), `apps/api` (NestJS 12 API) `packages/common` (`@jdevel/switchyard-common`, the request/response DTOs, domain types and flag evaluation all three apps share) and `packages/angular` (`@jdevel/switchyard-angular-client-sdk`, the Angular SDK apps install from npm). `apps/api/AGENTS.md` has NestJS-specific notes.

## Project standards

These apply to every workspace package, including new ones.

### Testing: Vitest

- Every package tests with **Vitest**. Do not add Jest, Karma, Jasmine, Mocha or `node:test`; oxlint rejects imports from `jest`, `@jest/globals` and `node:test`.
- Vitest globals are on everywhere (`describe`, `it`, `expect`, `vi`), so test files don't import them. Mocks are `vi.fn()` / `vi.spyOn()`.
- Unit tests sit next to the code as `*.spec.ts`. API end-to-end tests live in `apps/api/test/*.e2e-spec.ts`.
- `apps/web` and `apps/docs` run Vitest through Angular's `@angular/build:unit-test` builder (`ng test`), so there is no `vitest.config.ts` there; configure it in `angular.json`. Node packages have a `vitest.config.ts`.
- Coverage uses `@vitest/coverage-v8` (`pnpm test:cov`).
- Never commit `it.only` / `describe.only` or skipped tests: lint fails on both.

### Linting: oxlint

- Every package lints with **oxlint**, type-aware. Do not add ESLint or typescript-eslint.
- The shared rules are in the root `.oxlintrc.json`. Each package has its own `.oxlintrc.json` that `extends` it and only sets its environment plus package-specific overrides. Change shared rules at the root, not per package.
- Warnings fail the run (`denyWarnings`), as do unused `oxlint-disable` comments. If a rule is wrong for a package, turn it off in that package's config with a comment saying why, rather than sprinkling disable comments.
- `pnpm lint:fix` applies autofixes.
- In `apps/api`, keep classes that Nest injects as value imports. Nest resolves constructor dependencies from decorator metadata, and `import type` silently breaks that, which is why `consistent-type-imports` is off there.

### Formatting: Prettier

Prettier formats everything from the root config (`.prettierrc`). Run `pnpm format` before committing; `pnpm format:check` verifies.

### Shared tool versions

Tool versions used by more than one package (Vitest, coverage, Vite, oxlint, TypeScript, RxJS, Prettier) are pinned once in the `catalog:` block of `pnpm-workspace.yaml`. A package lists them as `"catalog:"`, never as its own version range.

### Every package provides the same scripts

`lint`, `lint:fix`, `typecheck`, `test`, `test:watch`, `test:cov`, `clean`, plus `build` / `dev` where they apply. Turborepo runs them from the root by name, so a new package needs these scripts to join `pnpm lint`, `pnpm test` and the rest.

## Before you finish

Run `pnpm check` from the root. It runs Prettier's check, then lint, typecheck, unit tests, e2e tests and the npm package checks across the repo. It must pass.

## Publishing to npm

`packages/common` (`@jdevel/switchyard-common`) and `packages/angular` (`@jdevel/switchyard-angular-client-sdk`) are published to npm. Every other workspace package stays `private`.

- A published package's exports are a public API that apps and other SDKs depend on. Removing or changing one is a breaking change.
- It ships only what its `files` lists, plus `package.json`, `README.md` and `LICENSE`. The README is the npm page.
- Its `check:pack` script (`scripts/check-pack.mjs`) packs it as `pnpm publish` would and runs `publint` and `@arethetypeswrong/cli` on the tarball. `pnpm check` runs it, and a new published package needs it too.
- Versions come from [Changesets](docs/releasing.md); never edit a published package's `version` by hand. A change to a published package that its users would notice needs a changeset in the same commit: write one in `.changeset/` (as `pnpm changeset` would), choosing patch, minor or major. Changes to the apps, tests or tooling need none.
- `@jdevel/switchyard-angular-client-sdk` is built by `ng build` (`@angular/build:library`, partial compilation) into `dist/`, which `publishConfig.directory` publishes. Its source `exports` points at `src/public-api.ts`; the build writes the published one. It supports Angular 22 (`peerDependencies`).

## Package rules

- Code in `packages/common` must stay framework-free, with no Angular, NestJS or decorator libraries, because it is bundled into the browser. Export new DTOs from `src/index.ts`.
- `apps/api` and `packages/common` are ESM: relative imports end in `.js`.
