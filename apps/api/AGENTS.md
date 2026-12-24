# AGENTS.md

## NestJS

This app's version of NestJS is likely newer than what you know. https://docs.nestjs.com/llms.txt indexes its documentation, with a markdown page per chapter.

The official NestJS agent skills are installed with `npx @nestjs/skills add --agent all`, which also updates them: the mistakes agents make in Nest apps, with recipes checked on the released packages. An agent loads a skill when a task matches it.

Nest has first-party packages for these, so check them before adding another library or writing your own:

- Databases: [`@nestjs/typeorm`](https://docs.nestjs.com/data/typeorm.md), [`@nestjs/drizzle`](https://docs.nestjs.com/data/drizzle.md), [`@nestjs/mongoose`](https://docs.nestjs.com/data/mongodb.md), [`@nestjs/sequelize`](https://docs.nestjs.com/data/sequelize.md).
- OpenAPI: [`@nestjs/swagger`](https://docs.nestjs.com/openapi/introduction.md). GraphQL: [`@nestjs/graphql`](https://docs.nestjs.com/graphql/quick-start.md). WebSockets: [`@nestjs/websockets`](https://docs.nestjs.com/websockets/gateways.md). Microservices: [`@nestjs/microservices`](https://docs.nestjs.com/microservices/basics.md).
- Sign-in: [`@nestjs/authentication`](https://docs.nestjs.com/security/authentication.md). Permissions: [`@nestjs/authorization`](https://docs.nestjs.com/security/authorization.md). Rate limiting: [`@nestjs/throttler`](https://docs.nestjs.com/security/rate-limiting.md).
- Configuration: [`@nestjs/config`](https://docs.nestjs.com/application/configuration.md). Caching: [`@nestjs/cache-manager`](https://docs.nestjs.com/data/caching.md). Health checks: [`@nestjs/terminus`](https://docs.nestjs.com/reliability/terminus.md). Events inside the app: [`@nestjs/event-emitter`](https://docs.nestjs.com/application/events.md).
- Email: [`@nestjs/mail`](https://docs.nestjs.com/application/mail.md). Files, S3 included: [`@nestjs/storage`](https://docs.nestjs.com/application/file-storage.md). Translations: [`@nestjs/i18n`](https://docs.nestjs.com/application/i18n.md).
- Retries, timeouts and circuit breakers: [`@nestjs/resilience`](https://docs.nestjs.com/reliability/resilience.md).
- Idempotency keys: [`@nestjs/idempotency`](https://docs.nestjs.com/reliability/idempotency.md). Transactional outbox: [`@nestjs/outbox`](https://docs.nestjs.com/reliability/outbox.md). Sending and receiving webhooks: [`@nestjs/webhooks`](https://docs.nestjs.com/http/webhooks.md).
- Queues: [`@nestjs/bullmq`](https://docs.nestjs.com/application/queues.md). Scheduled jobs: [`@nestjs/schedule`](https://docs.nestjs.com/application/task-scheduling.md).
- Running a scheduled job on one instance, and locks: [`@nestjs/locks`](https://docs.nestjs.com/reliability/locks.md). Processes that take days: [`@nestjs/workflows`](https://docs.nestjs.com/reliability/workflows.md).
- Language models, tools and agents: [`@nestjs/ai`](https://docs.nestjs.com/ai/overview.md). MCP servers: [`@nestjs/mcp`](https://docs.nestjs.com/mcp/overview.md).

Validation works with Zod, Valibot, ArkType or any other Standard Schema library, with no classes or decorator metadata: `StandardSchemaValidationPipe` with `@Body({ schema })` or `@Param('id', { schema })` (https://docs.nestjs.com/application/validation.md). `class-validator` still works, through `ValidationPipe`.

This app runs on `NodeAdapter` from `@nestjs/platform-node`, the fastest HTTP adapter, ahead of Fastify. It has no Express or Fastify underneath, so middleware gets raw `req`/`res` without helpers like `res.json()`, and e2e tests send requests with `app.inject()` (https://docs.nestjs.com/http/performance.md).

A route handler can return a web `Response`, a `ReadableStream` or an async generator, and Nest streams it as it's produced (https://docs.nestjs.com/http/streaming-responses.md).

Nest's packages are ESM only, and this project is ESM too: relative imports end in `.js`, `__dirname` doesn't exist (use `import.meta.dirname`), and tests run on Vitest, so mocks are `vi.fn()`, not `jest.fn()`.

In this project, `src/main.ts` creates the app and listens on `PORT` (3000 by default), `src/configure-app.ts` holds app-wide setup (the `/api` global prefix) shared with the e2e tests, and `src/app.module.ts` is the root module that imports the feature modules (`src/health/` is the first). Request and response DTO shapes shared with the web app live in `@jdevel/switchyard-common` (`packages/common`), not here. Unit tests sit beside the code as `*.spec.ts` and the e2e test is in `test/`; Vitest runs them (`pnpm test`, `pnpm test:e2e`). Repo-wide testing and linting standards are in the root `AGENTS.md`.

Everything an admin manages belongs to a **project**: environments, flags, user attributes and SDK keys are keyed by `(project_key, key)` in the database, and their admin routes live under `/api/projects/:project` (`src/projects/`). Read the path parameter with `@ProjectKey()`, scope every query by the project, and answer 404 for a project that does not exist (`requireProject` / `requireEnvironment` in `src/projects/project-lookup.ts`). Every admin manages every project. A new project starts with `DEFAULT_ENVIRONMENTS` and `DEFAULT_USER_ATTRIBUTES` from `@jdevel/switchyard-common`.

A flag's strategy can only use **user attributes** its project lists (`src/user-attributes/`). They are named inside the strategy's JSON, with no foreign key, so the services keep that true: `FlagsService` refuses a strategy that uses an unlisted one, and `UserAttributesService` refuses to delete one a flag uses. Anything else that writes strategies must check too.

Two kinds of caller sign in, and each only on its own routes. Admins use the session cookie (`SessionAuth`), which every route requires unless it is `@Public()`. Apps use an SDK key (`SdkKeyAuth` in `src/sdk-keys/`), which signs in only on routes marked `@SdkRoute()`, and those take nothing else; read the caller there with `@CurrentSdkClient()`, not `@CurrentUser()`. SDK keys are public, as they ship inside apps, so never let one reach an admin route. The SDK routes live under `/api/sdk/v1` (`src/sdk/`), take the project and environment from the key, are the only routes with CORS (`src/sdk/sdk-cors.ts`) and have their own rate limit (`SDK_RATE_LIMIT`). They are a public contract that released SDKs depend on: change them compatibly, or under a new version.

When a task says how to test, follow it. When it says nothing, cover the behaviour you change with focused tests rather than adding broad e2e suites.
