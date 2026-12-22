// Publishes each public workspace package whose version is not on npm yet, as the
// release workflow's last step (`pnpm release`, after `turbo run build`). pnpm packs it,
// from its `publishConfig.directory` with `workspace:` and `catalog:` versions replaced;
// npm publishes the tarball, which signs in with npm trusted publishing (OIDC) in
// GitHub Actions and attaches provenance there. Each release gets a git tag, and a line
// in $CHANGESETS_OUTPUT for the Changesets action to push it and create a GitHub release.
//
// `pnpm release --dry-run` packs and checks everything, and publishes nothing.
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dryRun = process.argv.includes('--dry-run');
const inCi = process.env.GITHUB_ACTIONS === 'true';

/** The workspace's public packages, each after the ones it depends on. */
function publicPackages() {
  const found = readdirSync(join(root, 'packages')).flatMap((name) => {
    const dir = join(root, 'packages', name);
    const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    return manifest.private ? [] : [{ dir, manifest }];
  });
  const names = new Set(found.map(({ manifest }) => manifest.name));
  const dependsOnAnother = ({ manifest }) =>
    Object.keys(manifest.dependencies ?? {}).some((name) => names.has(name));
  return [...found.filter((pkg) => !dependsOnAnother(pkg)), ...found.filter(dependsOnAnother)];
}

/** Whether npm already has this version. Any failure but a 404 stops the release. */
function isPublished(name, version) {
  try {
    execFileSync('npm', ['view', `${name}@${version}`, 'version'], { stdio: 'pipe' });
    return true;
  } catch (error) {
    const output = `${error.stdout ?? ''}${error.stderr ?? ''}`;
    if (/E404|404 Not Found|is not in this registry/.test(output)) {
      return false;
    }
    throw new Error(`Could not ask npm about ${name}@${version}:\n${output}`);
  }
}

/**
 * Runs `npm publish`. False if npm turns out to have the version already: for a minute or
 * so after a publish, `npm view` can still answer 404 for it.
 */
function publish(args, name, version) {
  // In Actions, npm's errors are read as well as shown. Elsewhere npm keeps the terminal,
  // which it needs to ask for two-factor authentication.
  const { status, stderr, error } = spawnSync('npm', args, {
    stdio: ['inherit', 'inherit', inCi ? 'pipe' : 'inherit'],
    encoding: 'utf8',
  });
  process.stderr.write(stderr ?? '');
  if (status === 0) {
    return true;
  }
  if (
    /cannot publish over the previously published versions/i.test(stderr ?? '') ||
    isPublished(name, version)
  ) {
    return false;
  }
  throw error ?? new Error(`npm publish failed for ${name}@${version} (exit code ${status}).`);
}

function tagExists(tag) {
  try {
    execFileSync('git', ['rev-parse', '--verify', '--quiet', `refs/tags/${tag}`], {
      stdio: 'pipe',
    });
    return true;
  } catch {
    return false;
  }
}

let released = 0;
for (const { dir, manifest } of publicPackages()) {
  const { name, version } = manifest;
  const tag = `${name}@${version}`;
  if (isPublished(name, version)) {
    console.log(`${tag} is on npm already.`);
    continue;
  }

  const destination = mkdtempSync(join(tmpdir(), 'switchyard-release-'));
  let published;
  try {
    execFileSync('pnpm', ['pack', '--pack-destination', destination], { cwd: dir, stdio: 'pipe' });
    const tarball = readdirSync(destination).find((file) => file.endsWith('.tgz'));
    const args = ['publish', join(destination, tarball), '--access', 'public'];
    if (version.includes('-')) {
      // A prerelease such as 0.2.0-next.0 doesn't become `latest`.
      args.push('--tag', 'next');
    }
    if (inCi) {
      args.push('--provenance');
    }
    if (dryRun) {
      args.push('--dry-run');
    }
    console.log(`${dryRun ? 'Would publish' : 'Publishing'} ${tag}`);
    published = publish(args, name, version);
  } finally {
    rmSync(destination, { recursive: true, force: true });
  }
  if (!published) {
    console.log(`${tag} is on npm already.`);
    continue;
  }
  released += 1;
  if (dryRun) {
    continue;
  }

  if (!tagExists(tag)) {
    execFileSync('git', ['tag', '-a', tag, '-m', tag], { cwd: root, stdio: 'inherit' });
  }
  if (process.env.CHANGESETS_OUTPUT) {
    appendFileSync(
      process.env.CHANGESETS_OUTPUT,
      `${JSON.stringify({ type: 'git-tag', tag, packageName: name })}\n`,
    );
  }
}

console.log(
  released === 0
    ? 'Nothing to publish.'
    : `${dryRun ? 'Checked' : 'Published'} ${released} package${released === 1 ? '' : 's'}.`,
);
