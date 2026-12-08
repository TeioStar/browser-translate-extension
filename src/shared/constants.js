export const DEFAULT_SETTINGS = {
  provider: "index",
  endpoint: "https://index-translate.bilibili.com/v1/chat/completions",
  apiKey: "",
  model: "Index-Translate-35B-A3B",
  targetLanguage: "简体中文",
  prompt: "你是一个准确、自然的网页翻译引擎。只输出译文，不要解释。",
  batchSize: 8,
  cacheDays: 7
};

export const SETTINGS_KEY = "settings";
export const CACHE_KEY = "translationCache";
export const INDEX_ENDPOINT = "https://index-translate.bilibili.com/v1/chat/completions";
export const INDEX_MODEL = "Index-Translate-35B-A3B";
export const RELEASES_LATEST_URL = "https://api.github.com/repos/TeioStar/browser-translate-extension/releases/latest";
export const RELEASE_ASSET_NAME_PATTERN = /^lite-translate-\d+\.\d+\.\d+\.zip$/;

export async function getSettings() {
  const stored = await chrome.storage.local.get(SETTINGS_KEY);
  return { ...DEFAULT_SETTINGS, ...(stored[SETTINGS_KEY] || {}) };
}

export async function saveSettings(settings) {
  await chrome.storage.local.set({
    [SETTINGS_KEY]: {
      ...DEFAULT_SETTINGS,
      ...settings,
      batchSize: Number(settings.batchSize || DEFAULT_SETTINGS.batchSize),
      cacheDays: Number(settings.cacheDays || DEFAULT_SETTINGS.cacheDays)
    }
  });
}

export function parseVersion(version) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!match) throw new Error("版本号格式无效。");
  return match.slice(1).map(Number);
}

export function isNewerVersion(candidate, current) {
  const candidateNumbers = parseVersion(candidate);
  const currentNumbers = parseVersion(current);
  for (let index = 0; index < candidateNumbers.length; index += 1) {
    if (candidateNumbers[index] !== currentNumbers[index]) {
      return candidateNumbers[index] > currentNumbers[index];
    }
  }
  return false;
}

export async function fetchLatestRelease() {
  const response = await fetch(RELEASES_LATEST_URL, {
    headers: { Accept: "application/vnd.github+json" }
  });
  if (!response.ok) throw new Error(`GitHub Release 查询失败：${response.status}`);
  const release = await response.json();
  const tagName = typeof release.tag_name === "string" ? release.tag_name : "";
  const version = tagName.replace(/^v/, "");
  parseVersion(version);
  const asset = (release.assets || []).find((item) => RELEASE_ASSET_NAME_PATTERN.test(item.name));
  if (!asset?.browser_download_url) throw new Error("最新 Release 缺少扩展安装包。");
  return {
    tagName,
    version,
    releaseUrl: release.html_url,
    downloadUrl: asset.browser_download_url,
    assetName: asset.name
  };
}
