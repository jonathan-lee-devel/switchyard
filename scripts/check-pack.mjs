// Checks the tarball a published package would put on npm, as pnpm packs it: from its
// `publishConfig.directory` when it has one, with `workspace:` and `catalog:` versions
// replaced. publint checks the package.json and files; @arethetypeswrong/cli checks
// that its types resolve for ESM and bundler consumers (the packages are ESM-only).
// Run from a package's directory: `node ../../scripts/check-pack.mjs`.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const destination = mkdtempSync(join(tmpdir(), 'switchyard-pack-'));
const run = (command, args) => execFileSync(command, args, { stdio: 'inherit' });

try {
  run('pnpm', ['pack', '--pack-destination', destination]);
  const [tarball] = readdirSync(destination).filter((name) => name.endsWith('.tgz'));
  if (!tarball) {
    throw new Error(`pnpm pack wrote no tarball to ${destination}`);
  }
  const path = join(destination, tarball);
  run('pnpm', ['exec', 'publint', '--strict', path]);
  run('pnpm', ['exec', 'attw', path, '--profile', 'esm-only']);
} catch (error) {
  // The tool has already explained; exit non-zero for Turborepo.
  process.exitCode = 1;
  if (!(error instanceof Error && 'status' in error)) {
    console.error(error);
  }
} finally {
  rmSync(destination, { recursive: true, force: true });
}
