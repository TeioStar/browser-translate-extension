import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

async function readJson(path) {
  return JSON.parse(await readFile(new URL(`../${path}`, import.meta.url), "utf8"));
}

test("release metadata keeps the extension version synchronized", async () => {
  const [manifest, packageMetadata, releaseManifest, releaseConfig] = await Promise.all([
    readJson("manifest.json"),
    readJson("package.json"),
    readJson(".release-please-manifest.json"),
    readJson("release-please-config.json")
  ]);

  assert.equal(packageMetadata.version, manifest.version);
  assert.equal(releaseManifest["."], manifest.version);
  assert.equal(releaseConfig["release-type"], "node");
  assert.ok(releaseConfig["extra-files"].includes("manifest.json"));
});
