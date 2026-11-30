export function normalizeSourceText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

export function createCacheKey({ provider, endpoint, model, targetLanguage, prompt, text }) {
  const input = [provider, endpoint, model, targetLanguage, prompt, normalizeSourceText(text)].join("\u241f");
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `v1:${(hash >>> 0).toString(16)}`;
}

export function stripCodeFence(value) {
  const text = String(value || "").trim();
  const match = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : text;
}

export function parseBatchTranslation(value, expectedIds) {
  let parsed;
  try {
    parsed = JSON.parse(stripCodeFence(value));
  } catch {
    try {
      const repaired = stripCodeFence(value).replace(/"(translation|text)"\s*>\s*/g, '"$1":"');
      parsed = JSON.parse(repaired);
    } catch {
      throw new Error("翻译服务返回了无法解析的批量结果。");
    }
  }

  if (!Array.isArray(parsed)) throw new Error("翻译服务没有返回 JSON 数组。");
  const byId = new Map();
  for (const item of parsed) {
    const id = String(item?.id || "");
    const translation = String(item?.translation || item?.text || "").trim();
    if (id && translation) byId.set(id, translation);
  }
  const missing = expectedIds.filter((id) => !byId.has(String(id)));
  if (missing.length) throw new Error(`翻译结果缺少 ${missing.length} 个段落。`);
  return expectedIds.map((id) => ({ id: String(id), translation: byId.get(String(id)) }));
}

export function buildBatchMessages(items, settings) {
  const system = [
    settings.prompt,
    `目标语言：${settings.targetLanguage}。`,
    "输入是 JSON 数组。严格只返回 JSON 数组，每项格式为 {\"id\":原id,\"translation\":\"译文\"}。",
    "保持输入顺序，不要解释，不要 Markdown。必须原样保留 __LT_TOKEN_数字__ 占位符。"
  ].join("\n");
  return [
    { role: "system", content: system },
    { role: "user", content: JSON.stringify(items.map(({ id, text }) => ({ id, text }))) }
  ];
}
