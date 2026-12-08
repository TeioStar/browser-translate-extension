import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  fetchLatestRelease,
  isNewerVersion,
  parseVersion,
  RELEASES_LATEST_URL
} from "../src/shared/constants.js";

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

test("version comparison only accepts stable extension versions", () => {
  assert.deepEqual(parseVersion("1.2.3"), [1, 2, 3]);
  assert.deepEqual(parseVersion("v1.2.3"), [1, 2, 3]);
  assert.throws(() => parseVersion("1.2"), /版本号格式无效/);
  assert.throws(() => parseVersion("1.2.3-beta"), /版本号格式无效/);
  assert.ok(isNewerVersion("1.0.2", "1.0.1"));
  assert.ok(isNewerVersion("1.1.0", "1.0.9"));
  assert.ok(isNewerVersion("2.0.0", "1.99.99"));
  assert.ok(!isNewerVersion("1.0.1", "1.0.1"));
  assert.ok(!isNewerVersion("1.0.0", "1.0.1"));
  assert.ok(!isNewerVersion("1.1.0", "1.2.0"));
});

test("latest release check uses the trusted repository and asset", async () => {
  assert.equal(RELEASES_LATEST_URL, "https://api.github.com/repos/TeioStar/browser-translate-extension/releases/latest");

  const requests = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    requests.push({ url, accept: init?.headers?.Accept });
    return {
      ok: true,
      status: 200,
      json: async () => ({
        tag_name: "v1.0.2",
        html_url: "https://github.com/TeioStar/browser-translate-extension/releases/tag/v1.0.2",
        assets: [
          { name: "lite-translate-1.0.2.zip.sha256", browser_download_url: "https://example.com/checksum" },
          { name: "lite-translate-1.0.2.zip", browser_download_url: "https://example.com/package" }
        ]
      })
    };
  };

  try {
    const release = await fetchLatestRelease();
    assert.deepEqual(requests, [{
      url: RELEASES_LATEST_URL,
      accept: "application/vnd.github+json"
    }]);
    assert.equal(release.tagName, "v1.0.2");
    assert.equal(release.version, "1.0.2");
    assert.equal(release.assetName, "lite-translate-1.0.2.zip");
    assert.equal(release.downloadUrl, "https://example.com/package");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
