import test from "node:test";
import assert from "node:assert/strict";
import {
  buildBatchMessages,
  createCacheKey,
  normalizeSourceText,
  parseBatchTranslation,
  stripCodeFence
} from "../src/shared/protocol.js";

test("normalizeSourceText collapses whitespace", () => {
  assert.equal(normalizeSourceText("  Hello\n  world  "), "Hello world");
});

test("cache key changes with provider dimensions", () => {
  const base = { provider: "index", endpoint: "https://example.com", model: "m", targetLanguage: "简体中文", prompt: "translate", text: "Hello" };
  assert.equal(createCacheKey(base), createCacheKey({ ...base }));
  assert.notEqual(createCacheKey(base), createCacheKey({ ...base, targetLanguage: "English" }));
  assert.notEqual(createCacheKey(base), createCacheKey({ ...base, prompt: "formal translation" }));
  assert.notEqual(createCacheKey(base), createCacheKey({ ...base, text: "World" }));
});

test("stripCodeFence accepts fenced JSON", () => {
  assert.equal(stripCodeFence("```json\n[{\"id\":\"1\"}]\n```"), '[{"id":"1"}]');
});

test("parseBatchTranslation preserves requested order", () => {
  const value = JSON.stringify([
    { id: "b", translation: "乙" },
    { id: "a", translation: "甲" }
  ]);
  assert.deepEqual(parseBatchTranslation(value, ["a", "b"]), [
    { id: "a", translation: "甲" },
    { id: "b", translation: "乙" }
  ]);
});

test("parseBatchTranslation accepts Index text field drift", () => {
  const value = JSON.stringify([{ id: "a", text: "模型偶尔使用 text 字段" }]);
  assert.deepEqual(parseBatchTranslation(value, ["a"]), [
    { id: "a", translation: "模型偶尔使用 text 字段" }
  ]);
});

test("parseBatchTranslation repairs observed Index greater-than delimiter drift", () => {
  const value = '[{"id":"a","text">模型偶尔把冒号输出为大于号"}]';
  assert.deepEqual(parseBatchTranslation(value, ["a"]), [
    { id: "a", translation: "模型偶尔把冒号输出为大于号" }
  ]);
});

test("parseBatchTranslation rejects incomplete output", () => {
  assert.throws(() => parseBatchTranslation('[{"id":"a","translation":"甲"}]', ["a", "b"]), /缺少 1 个段落/);
});

test("batch prompt requires strict JSON and token preservation", () => {
  const messages = buildBatchMessages([{ id: "a", text: "Use __LT_TOKEN_0__" }], {
    prompt: "只翻译",
    targetLanguage: "简体中文"
  });
  assert.match(messages[0].content, /严格只返回 JSON 数组/);
  assert.match(messages[0].content, /__LT_TOKEN_数字__/);
  assert.match(messages[1].content, /__LT_TOKEN_0__/);
});
