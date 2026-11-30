import { INDEX_MODEL } from "../../src/shared/constants.js";

function parseRequest(postData) {
  const requestBody = JSON.parse(postData || "{}");
  if (![INDEX_MODEL, "unreachable"].includes(requestBody.model)) {
    throw new Error("Mock Index 收到非预期模型。");
  }
  if (requestBody.temperature !== 0 || requestBody.stream !== false) {
    throw new Error("Mock Index 收到非预期采样参数。");
  }
  if (requestBody.chat_template_kwargs?.enable_thinking !== false) {
    throw new Error("Mock Index 要求显式关闭思考模式。");
  }
  const userMessage = requestBody.messages?.find((message) => message.role === "user");
  const items = JSON.parse(userMessage?.content || "[]");
  if (!Array.isArray(items) || items.some((item) => !item?.id || typeof item.text !== "string")) {
    throw new Error("Mock Index 收到无效的批量翻译请求。");
  }
  return { items, model: requestBody.model };
}

function createSuccessPayload(items) {
  const translations = items.map((item) => ({
    id: String(item.id),
    translation: `模拟译文：${item.text}`
  }));
  return {
    id: "mock-index-response",
    object: "chat.completion",
    choices: [{
      index: 0,
      finish_reason: "stop",
      message: {
        role: "assistant",
        content: JSON.stringify(translations)
      }
    }]
  };
}

export function createMockIndexResponse(postData) {
  try {
    const { items, model } = parseRequest(postData);
    if (model === "unreachable") {
      return {
        statusCode: 400,
        payload: { error: { message: "Mock 模型不可用。" } }
      };
    }
    return { statusCode: 200, payload: createSuccessPayload(items) };
  } catch (error) {
    return {
      statusCode: 400,
      payload: { error: { message: error.message } }
    };
  }
}
