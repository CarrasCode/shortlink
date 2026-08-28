import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest.json', root), 'utf8'));
assert.equal(manifest.manifest_version, 3);
assert.equal(manifest.name, 'curtu: acortador de enlaces');
assert.equal(
  manifest.description,
  'Acorta enlaces desde el menú contextual y copia automáticamente el enlace corto.',
);
assert.deepEqual(manifest.host_permissions, ['https://curtu.link/*']);
assert.ok(!manifest.permissions.includes('cookies'));
assert.ok(!manifest.permissions.includes('storage'));
assert.ok(!manifest.permissions.includes('tabs'));
assert.deepEqual(manifest.action, {
  default_title: 'Privacidad al acortar con curtu',
  default_popup: 'disclosure.html',
});
assert.ok(!manifest.content_scripts);

for (const path of [
  manifest.background.service_worker,
  manifest.action.default_popup,
  'disclosure.css',
  'offscreen.html',
  'offscreen.js',
  ...Object.values(manifest.icons),
  'src/api.js',
  'src/links.js',
]) {
  await readFile(new URL(path, root));
}

const disclosure = await readFile(new URL(manifest.action.default_popup, root), 'utf8');
const disclosureText = disclosure.replace(/\s+/g, ' ');
assert.match(disclosure, /<h1>Antes de acortar<\/h1>/);
assert.ok(
  disclosureText.includes(
    'Al usar curtu, la URL completa que elegiste se envía al servicio de curtu para crear el enlace corto y a Google Web Risk para comprobar amenazas.',
  ),
);
assert.ok(
  disclosureText.includes(
    'Nada se envía al abrir este panel. Cada envío requiere que elijas una opción de curtu en el menú contextual.',
  ),
);
assert.doesNotMatch(disclosure, /Contabo|dirección IP|Conservación/);
assert.match(disclosure, /https:\/\/curtu\.link\/app\/privacidad/);
assert.doesNotMatch(disclosure, /<(script|form)\b/i);

console.log('Manifest V3 structure and referenced extension files are valid.');
