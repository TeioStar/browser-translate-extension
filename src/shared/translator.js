import { CACHE_KEY, getSettings } from "./constants.js";
import { buildBatchMessages, createCacheKey, normalizeSourceText, parseBatchTranslation } from "./protocol.js";

const activeRequests = new Map();
const activeBatches = new Map();
const cancelledTasks = new Set();
let cacheWriteQueue = Promise.resolve();
let cacheGeneration = 0;

function getRequestHeaders(settings) {
  const headers = { "Content-Type": "application/json" };
  if (settings.apiKey) headers.Authorization = `Bearer ${settings.apiKey}`;
  return headers;
}

function buildRequestBody(items, settings) {
  const body = {
    model: settings.model,
    temperature: 0,
    stream: false,
    messages: buildBatchMessages(items, settings)
  };
  if (settings.provider === "index") body.chat_template_kwargs = { enable_thinking: false };
  return body;
}

async function readCache() {
  try {
    const stored = await chrome.storage.local.get(CACHE_KEY);
    return stored[CACHE_KEY] || {};
  } catch {
    return {};
  }
}

function updateCache(entries, generation) {
  cacheWriteQueue = cacheWriteQueue
    .catch(() => {})
    .then(async () => {
      if (generation !== cacheGeneration) return;
      const cache = await readCache();
      if (generation !== cacheGeneration) return;
      for (const [key, value] of entries) cache[key] = value;
      const recentEntries = Object.entries(cache)
        .sort((left, right) => right[1].createdAt - left[1].createdAt)
        .slice(0, 1500);
      await chrome.storage.local.set({ [CACHE_KEY]: Object.fromEntries(recentEntries) });
    });
  return cacheWriteQueue.catch(() => {});
}

export function clearTranslationCache() {
  cacheGeneration += 1;
  cacheWriteQueue = cacheWriteQueue
    .catch(() => {})
    .then(() => chrome.storage.local.remove(CACHE_KEY));
  return cacheWriteQueue;
}

function throwIfCancelled(taskId) {
  if (taskId && cancelledTasks.has(taskId)) throw new Error("翻译已取消。");
}

function parseEndpoint(settings) {
  let url;
  try {
    url = new URL(settings.endpoint);
  } catch {
    throw new Error("翻译接口地址无效。");
  }
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("翻译接口仅支持 HTTP 或 HTTPS 地址。");
  }
  return url;
}

function mapHttpError(response, payload) {
  const detail = payload?.error?.message || payload?.message;
  if (response.status === 412) return new Error("Index 服务拒绝了扩展请求（HTTP 412）。请重新加载扩展后重试。");
  if (response.status === 429) return new Error("翻译服务请求过于频繁，请稍后重试。");
  if (response.status >= 500) return new Error(`翻译服务暂时不可用（HTTP ${response.status}）。`);
  return new Error(detail || `翻译请求失败（HTTP ${response.status}）。`);
}

async function requestTranslations(items, settings, taskId) {
  throwIfCancelled(taskId);
  const controller = new AbortController();
  if (taskId) {
    const existing = activeRequests.get(taskId);
    existing?.add(controller);
    if (!existing) activeRequests.set(taskId, new Set([controller]));
  }
  try {
    throwIfCancelled(taskId);
    const response = await fetch(settings.endpoint, {
      method: "POST",
      headers: getRequestHeaders(settings),
      body: JSON.stringify(buildRequestBody(items, settings)),
      signal: controller.signal
    });
    const raw = await response.text();
    let payload = {};
    try {
      payload = JSON.parse(raw);
    } catch {
      if (!response.ok) throw mapHttpError(response, {});
    }
    if (!response.ok) throw mapHttpError(response, payload);
    const content = payload?.choices?.[0]?.message?.content;
    if (!content) throw new Error("翻译服务返回了空结果。");
    return parseBatchTranslation(content, items.map((item) => item.id));
  } catch (error) {
    if (error?.name === "AbortError") throw new Error("翻译已取消。");
    if (error instanceof TypeError) throw new Error("无法连接翻译服务。请检查网络、接口地址和站点权限。");
    throw error;
  } finally {
    if (taskId) {
      const controllers = activeRequests.get(taskId);
      controllers?.delete(controller);
      if (controllers?.size === 0) activeRequests.delete(taskId);
    }
  }
}

export function cancelTranslation(taskId) {
  if (!taskId) return;
  cancelledTasks.add(taskId);
  for (const controller of activeRequests.get(taskId) || []) controller.abort();
  activeRequests.delete(taskId);
}

export async function translateBatch(inputItems, overrides = {}) {
  const taskId = overrides.taskId;
  const generation = cacheGeneration;
  if (taskId) activeBatches.set(taskId, (activeBatches.get(taskId) || 0) + 1);
  try {
    throwIfCancelled(taskId);
    const settings = { ...(await getSettings()), ...overrides };
    throwIfCancelled(taskId);
    const items = inputItems
      .map((item) => ({ id: String(item.id), text: normalizeSourceText(item.text) }))
      .filter((item) => item.text);

    if (!items.length) return [];
    if (!settings.endpoint || !settings.model) throw new Error("请先完成翻译服务设置。");
    const endpoint = parseEndpoint(settings);
    const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
    if (settings.provider === "custom" && !settings.apiKey && !localHosts.has(endpoint.hostname)) {
      throw new Error("自定义云端接口需要填写 API Key。");
    }

    const cache = await readCache();
    throwIfCancelled(taskId);
    const now = Date.now();
    const maxAge = Number(settings.cacheDays || 7) * 24 * 60 * 60 * 1000;
    const results = new Map();
    const pending = [];

    for (const item of items) {
      const key = createCacheKey({ ...settings, text: item.text });
      const cached = cache[key];
      if (cached && now - cached.createdAt <= maxAge) {
        results.set(item.id, { id: item.id, translation: cached.translation, cached: true });
      } else {
        pending.push({ ...item, cacheKey: key });
      }
    }

    if (pending.length) {
      const fresh = await requestTranslations(pending, settings, taskId);
      throwIfCancelled(taskId);
      const cacheEntries = [];
      for (const item of fresh) {
        const source = pending.find((candidate) => candidate.id === item.id);
        results.set(item.id, { ...item, cached: false });
        cacheEntries.push([source.cacheKey, { translation: item.translation, createdAt: now }]);
      }
      await updateCache(cacheEntries, generation);
    }

    return items.map((item) => results.get(item.id));
  } finally {
    if (taskId) {
      const activeCount = activeBatches.get(taskId) || 0;
      if (activeCount > 1) {
        activeBatches.set(taskId, activeCount - 1);
      } else {
        activeBatches.delete(taskId);
        cancelledTasks.delete(taskId);
      }
    }
  }
}

export async function translateText(text, overrides = {}) {
  const [result] = await translateBatch([{ id: "single", text }], overrides);
  return result.translation;
}
