import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest.json', root), 'utf8'));
assert.equal(manifest.manifest_version, 3);
assert.deepEqual(manifest.host_permissions, ['https://curtu.link/*']);
assert.ok(!manifest.permissions.includes('cookies'));
assert.ok(!manifest.action);

for (const path of [
  manifest.background.service_worker,
  'offscreen.html',
  'offscreen.js',
  ...Object.values(manifest.icons),
  'src/api.js',
  'src/links.js',
]) {
  await readFile(new URL(path, root));
}

console.log('Manifest V3 structure and referenced extension files are valid.');
