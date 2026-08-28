import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const dosDate = (1 << 5) | 1;
export const packageFiles = [
  "disclosure.css",
  "disclosure.html",
  "manifest.json",
  "offscreen.html",
  "offscreen.js",
  "icons/icon-16.png",
  "icons/icon-32.png",
  "icons/icon-48.png",
  "icons/icon-128.png",
  "src/api.js",
  "src/background.js",
  "src/links.js",
].sort();

const crcTable = Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit++)
    crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  return crc >>> 0;
});

function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff];
  return (crc ^ 0xffffffff) >>> 0;
}

function localHeader(name, data) {
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(0x0800, 6);
  header.writeUInt16LE(dosDate, 12);
  header.writeUInt32LE(crc32(data), 14);
  header.writeUInt32LE(data.length, 18);
  header.writeUInt32LE(data.length, 22);
  header.writeUInt16LE(name.length, 26);
  return header;
}

function centralHeader(name, data, offset) {
  const header = Buffer.alloc(46);
  header.writeUInt32LE(0x02014b50, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(20, 6);
  header.writeUInt16LE(0x0800, 8);
  header.writeUInt16LE(dosDate, 14);
  header.writeUInt32LE(crc32(data), 16);
  header.writeUInt32LE(data.length, 20);
  header.writeUInt32LE(data.length, 24);
  header.writeUInt16LE(name.length, 28);
  header.writeUInt32LE(offset, 42);
  return header;
}

export async function buildPackage() {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const path of packageFiles) {
    const name = Buffer.from(path);
    const data = await readFile(new URL(path, root));
    const header = localHeader(name, data);
    localParts.push(header, name, data);
    centralParts.push(centralHeader(name, data, offset), name);
    offset += header.length + name.length + data.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(packageFiles.length, 8);
  end.writeUInt16LE(packageFiles.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, centralDirectory, end]);
}

async function main() {
  const manifest = JSON.parse(
    await readFile(new URL("manifest.json", root), "utf8"),
  );
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  const archive = await buildPackage();
  const outputDirectory = new URL("dist/", root);
  const output = new URL(
    `curtu-extension-${manifest.version}.zip`,
    outputDirectory,
  );
  await mkdir(outputDirectory, { recursive: true });
  await writeFile(output, archive);
  console.log(
    `Wrote ${fileURLToPath(output)} with ${packageFiles.length} files.`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
