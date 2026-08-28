import assert from "node:assert/strict";
import test from "node:test";

import { buildPackage, packageFiles } from "../scripts/package.mjs";

test("builds a deterministic archive with manifest.json at the root", async () => {
  const first = await buildPackage();
  const second = await buildPackage();
  assert.deepEqual(first, second);
  assert.equal(first.readUInt32LE(0), 0x04034b50);
  const firstNameLength = first.readUInt16LE(26);
  assert.equal(
    first.subarray(30, 30 + firstNameLength).toString(),
    "disclosure.css",
  );
  assert.deepEqual(packageFiles, [
    "disclosure.css",
    "disclosure.html",
    "icons/icon-128.png",
    "icons/icon-16.png",
    "icons/icon-32.png",
    "icons/icon-48.png",
    "manifest.json",
    "offscreen.html",
    "offscreen.js",
    "src/api.js",
    "src/background.js",
    "src/links.js",
  ]);
  for (const path of packageFiles)
    assert.match(
      first.toString("latin1"),
      new RegExp(path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    );
  for (const excluded of [
    "README.md",
    "package.json",
    "scripts/package.mjs",
    "test/package.test.js",
  ]) {
    assert.doesNotMatch(
      first.toString("latin1"),
      new RegExp(excluded.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    );
  }
});
