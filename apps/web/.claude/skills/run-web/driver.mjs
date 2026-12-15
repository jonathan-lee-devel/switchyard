#!/usr/bin/env node
// Drives the Switchyard admin portal in headless Chrome. Reads one command per line
// from stdin (see SKILL.md) and prints what each did. The rest of a line after the
// command is one argument, such as a selector with spaces; `fill` and `select` take a
// second one after ` :: `. Playwright is installed outside
// the repo on first use, and the signed-in session is saved there between runs, since
// the API allows only 5 sign-ins a minute.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

const HERE = import.meta.dirname;
const API_ENV = join(HERE, '../../../../api/.env');
const STATE_DIR = process.env.RUN_WEB_DIR ?? join(tmpdir(), 'switchyard-run-web');
const SHOTS = join(STATE_DIR, 'shots');
const SESSION = join(STATE_DIR, 'session.json');
const BASE = (process.env.WEB_URL ?? 'http://localhost:4200').replace(/\/$/, '');

mkdirSync(SHOTS, { recursive: true });
if (!existsSync(join(STATE_DIR, 'node_modules/playwright-core'))) {
  console.log(`[driver] installing playwright-core into ${STATE_DIR}`);
  execFileSync('npm', ['install', '--silent', '--prefix', STATE_DIR, 'playwright-core'], {
    stdio: 'inherit',
  });
}
const { chromium } = createRequire(join(STATE_DIR, 'noop.js'))('playwright-core');

if (!process.env.ADMIN_EMAIL && existsSync(API_ENV)) {
  process.loadEnvFile(API_ENV);
}

const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL ?? 'chrome' });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  ...(existsSync(SESSION) ? { storageState: SESSION } : {}),
});
const page = await context.newPage();
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));

let shot = 0;
const commands = {
  /** nav /environments: opens a page, signing in first if it lands on /sign-in. */
  async nav(path) {
    await page.goto(BASE + path);
    await page.waitForLoadState('networkidle');
    if (new URL(page.url()).pathname === '/sign-in') {
      await commands.signin();
    }
    return page.url();
  },
  /** signin: signs in as ADMIN_EMAIL / ADMIN_PASSWORD (from apps/api/.env). */
  async signin() {
    if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
      throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD are not set, nor in apps/api/.env');
    }
    await page.fill('input[autocomplete="username"]', process.env.ADMIN_EMAIL);
    await page.fill('input[autocomplete="current-password"]', process.env.ADMIN_PASSWORD);
    await page.click('button[type="submit"]');
    await page
      .waitForURL((url) => url.pathname !== '/sign-in', { timeout: 10_000 })
      .catch(() => {
        throw new Error(
          `still on sign-in: ${(errors.at(-1) ?? 'see the screenshot').slice(0, 300)}`,
        );
      });
    await context.storageState({ path: SESSION });
    return `signed in, now at ${page.url()}`;
  },
  async click(selector) {
    await page.click(selector);
    return 'ok';
  },
  /** fill <selector> :: <text> */
  async fill(selector, text = '') {
    await page.fill(selector, text);
    return 'ok';
  },
  /** select <selector> :: <option value> */
  async select(selector, value = '') {
    return (await page.selectOption(selector, value)).join(',');
  },
  /** wait-for <selector>, or wait-for gone <selector> */
  async 'wait-for'(arg) {
    const gone = arg.startsWith('gone ');
    await page.waitForSelector(gone ? arg.slice(5) : arg, {
      state: gone ? 'detached' : 'visible',
      timeout: 10_000,
    });
    return 'ok';
  },
  /** text <selector>: the text of every match, one per line. */
  async text(selector) {
    return (await page.locator(selector).allTextContents())
      .map((t) => t.replace(/\s+/g, ' ').trim())
      .join('\n');
  },
  /** screenshot [name]: saves a PNG of the viewport and prints its path. */
  async screenshot(name) {
    const path = join(SHOTS, `${String(++shot).padStart(2, '0')}-${name ?? 'shot'}.png`);
    await page.screenshot({ path });
    return path;
  },
  /** errors: console errors and uncaught exceptions so far. */
  async errors() {
    return errors.length ? errors.join('\n') : 'none';
  },
};

let failed = false;
for await (const line of createInterface({ input: process.stdin })) {
  const [name = '', rest = ''] = line.trim().split(/\s+(.*)/s);
  const args = rest ? rest.split(' :: ') : [];
  if (!name || name.startsWith('#')) {
    continue;
  }
  const command = commands[name];
  try {
    if (!command) {
      throw new Error(`unknown command; use ${Object.keys(commands).join(', ')}`);
    }
    console.log(`> ${line.trim()}\n${await command(...args)}`);
  } catch (error) {
    failed = true;
    const path = join(SHOTS, `failed-${name}.png`);
    await page.screenshot({ path }).catch(() => undefined);
    console.log(`> ${line.trim()}\nFAILED: ${error.message.split('\n')[0]}\n(screenshot: ${path})`);
    if (errors.length) {
      console.log(`console errors:\n${errors.join('\n')}`);
    }
    break;
  }
}
await browser.close();
process.exitCode = failed ? 1 : 0;
