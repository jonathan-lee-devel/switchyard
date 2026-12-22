// The packages as an app gets them from npm: packed as `pnpm publish` would, installed
// into a fresh Angular app with SSR (e2e/fixture) outside the workspace, built, and
// asked for a page. A fake Switchyard API answers the SDK, so the test needs no
// database. It needs the registry, or pnpm's store, for Angular's packages.
import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { type Server, createServer } from 'node:http';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const PACKAGE = resolve(import.meta.dirname, '..');
const COMMON = resolve(PACKAGE, '../common');
const SDK_KEY = `sysdk_0123456789abcdef_${'e'.repeat(43)}`;

const SNAPSHOT = {
  project: 'fixture',
  environment: 'production',
  flags: [
    {
      key: 'dark-mode',
      type: 'boolean',
      values: [false, true],
      enabled: true,
      killed: false,
      strategy: { kind: 'everyone', serve: true },
      updatedAt: '2026-12-20T00:00:00.000Z',
    },
    {
      key: 'cta-copy',
      type: 'variants',
      values: ['control', 'ship-it'],
      enabled: true,
      killed: false,
      strategy: { kind: 'everyone', serve: 'ship-it' },
      updatedAt: '2026-12-20T00:00:00.000Z',
    },
  ],
};

/** The SDK routes, as far as the SDK uses them, for one key. */
function fakeApi(requests: string[]): Server {
  return createServer((request, response) => {
    requests.push(`${request.method} ${request.url}`);
    response.setHeader('Access-Control-Allow-Origin', '*');
    if (request.headers.authorization !== `Bearer ${SDK_KEY}`) {
      response.writeHead(401).end();
      return;
    }
    if (request.url === '/api/sdk/v1/flags') {
      response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(SNAPSHOT));
    } else if (request.url === '/api/sdk/v1/stream') {
      response.writeHead(200, { 'Content-Type': 'text/event-stream' });
      response.write(`event: snapshot\ndata: ${JSON.stringify(SNAPSHOT)}\n\n`);
    } else {
      response.writeHead(404).end();
    }
  });
}

function listen(server: Server): Promise<number> {
  return new Promise((done) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      done(typeof address === 'object' && address ? address.port : 0);
    });
  });
}

function run(command: string, args: string[], cwd: string): void {
  execFileSync(command, args, { cwd, stdio: 'pipe', env: { ...process.env, CI: 'true' } });
}

/** Packs a workspace package as `pnpm publish` would, into `destination`; its file name. */
function pack(directory: string, destination: string): string {
  const before = new Set(readdirSync(destination));
  run('pnpm', ['pack', '--pack-destination', destination], directory);
  const tarball = readdirSync(destination).find((name) => !before.has(name));
  if (!tarball) {
    throw new Error(`pnpm pack wrote nothing for ${directory}`);
  }
  return tarball;
}

/** A port nothing listens on: found by listening, then closing at once. */
async function freePort(): Promise<number> {
  const probe = createServer();
  const port = await listen(probe);
  await new Promise((done) => probe.close(done));
  return port;
}

/**
 * Waits until the server accepts connections. It doesn't ask for a page, so the one
 * page the test asks for is the only render.
 */
async function waitForPort(port: number): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt++) {
    const open = await new Promise<boolean>((done) => {
      const socket = connect(port, 'localhost')
        .once('connect', () => {
          socket.end();
          done(true);
        })
        .once('error', () => done(false));
    });
    if (open) {
      return;
    }
    await new Promise((done) => setTimeout(done, 100));
  }
  throw new Error(`Nothing listens on port ${port}`);
}

describe('an Angular app that installs the packages', () => {
  const requests: string[] = [];
  const api = fakeApi(requests);
  let workspace: string;
  let app: string;
  let ssr: ChildProcess | undefined;
  let html: string;

  beforeAll(async () => {
    const apiPort = await listen(api);
    workspace = mkdtempSync(join(tmpdir(), 'switchyard-consumer-'));
    const tarballs = join(workspace, 'tarballs');
    cpSync(join(PACKAGE, 'e2e/fixture'), join(workspace, 'app'), { recursive: true });
    app = join(workspace, 'app');
    execFileSync('mkdir', ['-p', tarballs]);
    const common = pack(COMMON, tarballs);
    const angular = pack(PACKAGE, tarballs);

    const manifest = join(app, 'package.json');
    writeFileSync(
      manifest,
      readFileSync(manifest, 'utf8').replace(
        'SWITCHYARD_ANGULAR_TARBALL',
        `file:../tarballs/${angular}`,
      ),
    );
    // Its own workspace, so pnpm doesn't look for the repo's, and @jdevel/switchyard-common from
    // its tarball rather than the registry, where this version isn't published.
    writeFileSync(
      join(app, 'pnpm-workspace.yaml'),
      [
        'overrides:',
        `  '@jdevel/switchyard-common': file:../tarballs/${common}`,
        'allowBuilds:',
        '  esbuild: false',
        '  lmdb: false',
        '  msgpackr-extract: false',
        "  '@parcel/watcher': false",
        '',
      ].join('\n'),
    );
    writeFileSync(
      join(app, 'src/app/switchyard.ts'),
      [
        `export const SWITCHYARD_API_URL = 'http://127.0.0.1:${apiPort}';`,
        `export const SWITCHYARD_SDK_KEY = '${SDK_KEY}';`,
        '',
      ].join('\n'),
    );

    run('pnpm', ['install', '--prefer-offline', '--no-frozen-lockfile'], app);
    run('pnpm', ['exec', 'ng', 'build'], app);

    const ssrPort = await freePort();
    ssr = spawn('node', ['dist/server/server.mjs'], {
      cwd: app,
      // Angular's SSR server answers only the hosts it is told to trust.
      // Only what a production server would have, not the test runner's environment.
      env: {
        PATH: process.env['PATH'] ?? '',
        HOME: process.env['HOME'] ?? '',
        NODE_ENV: 'production',
        PORT: String(ssrPort),
        NG_ALLOWED_HOSTS: 'localhost',
      },
      stdio: 'pipe',
    });
    await waitForPort(ssrPort);
    html = await (await fetch(`http://localhost:${ssrPort}/`)).text();
  });

  afterAll(() => {
    ssr?.kill();
    api.close();
    // KEEP_CONSUMER_APP=1 keeps the built app, to look into a failure.
    if (workspace && !process.env['KEEP_CONSUMER_APP']) {
      rmSync(workspace, { recursive: true, force: true });
    }
  });

  it('installs the published files only', () => {
    const installed = join(app, 'node_modules/@jdevel/switchyard-angular-client-sdk');
    expect(readdirSync(installed).toSorted()).toEqual([
      'LICENSE',
      'README.md',
      'fesm2022',
      'package.json',
      'types',
    ]);
    const manifest: unknown = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8'));
    expect(manifest).toMatchObject({
      dependencies: { '@jdevel/switchyard-common': expect.stringMatching(/^\^\d/) },
    });
  });

  it('builds for the browser and the server, typed flags included', () => {
    // The build type-checks the app, including flags.ts's @ts-expect-error lines: had
    // typed flags stopped working through the published types, it would have failed.
    expect(readdirSync(join(app, 'dist'))).toEqual(expect.arrayContaining(['browser', 'server']));
  });

  it('renders the page on the server with the flags the API serves', () => {
    expect(html).toContain('Dark mode: on');
    expect(html).toContain('CTA: ship-it');
    expect(html).toContain('Ready: true');
  });

  it('hands the flags to the browser in the page', () => {
    const state = /<script id="ng-state" type="application\/json">(.*?)<\/script>/s.exec(html);
    expect(state?.[1]).toContain('switchyard.flags');
    expect(state?.[1]).toContain('ship-it');
  });

  it('fetched the flags once, for the page and not while building, and opened no stream on the server', () => {
    expect(requests).toEqual(['GET /api/sdk/v1/flags']);
  });
});
