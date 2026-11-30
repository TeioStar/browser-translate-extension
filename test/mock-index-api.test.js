import test from "node:test";
import assert from "node:assert/strict";
import { createMockIndexResponse } from "../scripts/e2e/mock-index-api.mjs";

function createPostData(items, model = "Index-Translate-35B-A3B") {
  return JSON.stringify({
    model,
    temperature: 0,
    stream: false,
    chat_template_kwargs: { enable_thinking: false },
    messages: [
      { role: "system", content: "translate" },
      { role: "user", content: JSON.stringify(items) }
    ]
  });
}

test("mock Index returns deterministic translations and preserves protected text", () => {
  const response = createMockIndexResponse(createPostData([
    { id: "a", text: "Open https://example.com and keep __LT_TOKEN_0__." }
  ]));
  assert.equal(response.statusCode, 200);
  const translations = JSON.parse(response.payload.choices[0].message.content);
  assert.deepEqual(translations, [{
    id: "a",
    translation: "模拟译文：Open https://example.com and keep __LT_TOKEN_0__."
  }]);
});

test("mock Index exposes a deterministic provider failure", () => {
  const response = createMockIndexResponse(createPostData([{ id: "a", text: "Hello" }], "unreachable"));
  assert.equal(response.statusCode, 400);
  assert.match(response.payload.error.message, /不可用/);
});

test("mock Index rejects requests that drift from the production contract", () => {
  const request = JSON.parse(createPostData([{ id: "a", text: "Hello" }]));
  request.chat_template_kwargs.enable_thinking = true;
  const response = createMockIndexResponse(JSON.stringify(request));
  assert.equal(response.statusCode, 400);
  assert.match(response.payload.error.message, /关闭思考模式/);
});
