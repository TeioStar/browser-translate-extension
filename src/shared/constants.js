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
