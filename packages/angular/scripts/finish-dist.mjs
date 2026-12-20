// After `ng build`: the build copies package.json into dist/ whole, including
// `publishConfig.directory`, which only pnpm reads, from this folder's package.json, to
// find dist/. Left in the published package.json, npm warns that it doesn't know it.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const path = join(import.meta.dirname, '../dist/package.json');
const manifest = JSON.parse(readFileSync(path, 'utf8'));
if (manifest.publishConfig) {
  delete manifest.publishConfig.directory;
}
writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`);
