---
name: run-web
description: Run, start, drive, sign in to and screenshot the Switchyard admin portal (apps/web) in headless Chrome, against the local API and Postgres. Use to check a UI change in the real app, click through flags or environments, or take screenshots to compare with the Paper design.
---

# Run the admin portal (apps/web)

The admin portal is an Angular app served by `ng serve`, which proxies `/api` to the
NestJS API on :3000, backed by Postgres in Docker. You drive it with
`.claude/skills/run-web/driver.mjs`. The driver runs headless Chrome from one command
per line on stdin, signs in by itself, and saves screenshots. Paths here are relative
to `apps/web/`.

Verified on macOS with Google Chrome installed, Docker running and `pnpm install` done.

## 1. Check what is already running

The user usually has `pnpm dev` running from the repo root. It serves the API on
:3000, the admin on :4200 and the docs on :4300. Check before starting anything:

```bash
curl -s localhost:3000/api/health                          # {"status":"ok",...}
curl -s -o /dev/null -w "web %{http_code}\n" localhost:4200   # web 200
```

If nothing answers, start Postgres, then ask the user to run `pnpm dev` from the root.
That's their usual way to start everything; this skill was verified against a
`pnpm dev` they already had running, not a cold start.

```bash
pnpm --filter @jdevel/switchyard-api db:up
```

## 2. Start a side admin server (recommended)

Start your own admin dev server on :4400, next to the user's, so you see your
changes without touching theirs. It uses the same API through the proxy. Run it in
the background, then poll:

```bash
pnpm exec ng serve --port 4400
until curl -sf http://localhost:4400 >/dev/null; do sleep 1; done
```

Stop it afterwards with `lsof -ti:4400 -sTCP:LISTEN | xargs kill`. Don't use :4300,
which belongs to the docs app.

## 3. Drive it

```bash
WEB_URL=http://localhost:4400 node .claude/skills/run-web/driver.mjs <<'EOF'
nav /environments
wait-for .env
screenshot environments
click button:has-text("+ New environment")
fill [role="dialog"] input[placeholder="QA"] :: QA
select [role="dialog"] select :: staging
screenshot new-environment
click [role="dialog"] button[type="submit"]
wait-for gone [role="dialog"]
text .env__key
click button[aria-label="Delete QA"]
fill [role="dialog"] input :: qa
click [role="dialog"] button[type="submit"]
wait-for gone [role="dialog"]
errors
EOF
```

Each command prints what it did. Screenshots go to `$TMPDIR/switchyard-run-web/shots/`;
open them and look. The driver stops at the first failure, and then saves
`shots/failed-<command>.png` and prints the page's console errors.

| Command                        | Does                                                                      |
| ------------------------------ | ------------------------------------------------------------------------- |
| `nav <path>`                   | Opens `WEB_URL` + path, and signs in first if it lands on `/sign-in`      |
| `signin`                       | Signs in with `ADMIN_EMAIL`/`ADMIN_PASSWORD`, read from `apps/api/.env`   |
| `click <selector>`             | Playwright selector; the rest of the line is the selector, spaces allowed |
| `fill <selector> :: <text>`    | Types into an input; `::` separates the value                             |
| `select <selector> :: <value>` | Picks an `<option>` by value                                              |
| `wait-for [gone] <selector>`   | Waits up to 10s for it to show, or with `gone` to leave                   |
| `text <selector>`              | Prints the text of every match, one per line                              |
| `screenshot [name]`            | Saves a 1440×900 PNG and prints its path                                  |
| `errors`                       | Prints console errors and uncaught exceptions so far                      |

`WEB_URL` defaults to `http://localhost:4200`. A line starting with `#` is skipped.

## Gotchas

- **`@jdevel/switchyard-common` is not pre-bundled.** `angular.json` excludes it from
  Vite's pre-bundling (`prebundle.exclude`), so a running server serves
  `packages/common/dist`, which `pnpm dev` rebuilds on change, and picks up new
  exports without a restart. Before that setting (2026-12-19), a long-running
  `ng serve` kept the package as it was at startup and failed with `does not provide
an export named …` from `.angular/cache/…/vite/deps/@jdevel_switchyard-common.js`: the
  sidebar did nothing, and `nav` landed on `/`. If that error shows up, the user's
  server started before the setting, or common's `dev` watcher isn't running: ask
  them to restart `pnpm dev`. Don't kill their server.
- **Sign-in is limited to 5 a minute per client, then a 5-minute wait.** The driver
  saves the session to `$TMPDIR/switchyard-run-web/session.json` and reuses it, so it
  signs in only once. Cookies are per host, not per port, so a session from :4400
  works on :4200 as well.
- **Driving the app writes to the user's local database.** Clean up what you create
  (the example above deletes the QA environment it makes).
- **The local database may have no flags**, so the Environments counts read
  "0 OF 0 · no flags". The page tests cover populated data, using the fake API's seed
  flags.
- **There's no `chromium-cli` and no Playwright in the repo.** On first run the driver
  runs `npm install playwright-core` into `$TMPDIR/switchyard-run-web` and launches the
  installed Google Chrome (`channel: 'chrome'`), so no browser download is needed. Set
  `CHROME_CHANNEL` to use a different channel.
- The 401 in the console before signing in is the portal checking for a session.
  That's expected.

## Tests

From the repo root, `pnpm check` runs Prettier, then lint, typecheck, and unit and e2e
tests. `pnpm test` in `apps/web` runs only the admin's Vitest suite.

## Troubleshooting

- `Unexpected token "" while parsing css selector "button:has-text("+"`: an old
  version of the driver split lines on spaces. The current one takes the rest of the
  line as the selector. Put values after `::`.
- `nav` prints `http://localhost:4200/` for a deeper path and nothing renders: see the
  `@jdevel/switchyard-common` gotcha above.
