import test from "node:test";
import assert from "node:assert/strict";

function deferred() {
  let resolve;
  const promise = new Promise((next) => { resolve = next; });
  return { promise, resolve };
}

function installChromeStorage(initial = {}, getHook) {
  const values = structuredClone(initial);
  globalThis.chrome = {
    storage: {
      local: {
        async get(key) {
          if (getHook) await getHook(key);
          return { [key]: values[key] };
        },
        async set(update) {
          Object.assign(values, structuredClone(update));
        },
        async remove(key) {
          delete values[key];
        }
      }
    }
  };
  return values;
}

async function loadTranslator(label) {
  return import(`../src/shared/translator.js?test=${label}-${Date.now()}-${Math.random()}`);
}

test("cancelling during settings read prevents the first network request", async () => {
  const settingsRead = deferred();
  installChromeStorage({}, (key) => key === "settings" ? settingsRead.promise : undefined);
  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    throw new Error("fetch should not run");
  };
  const translator = await loadTranslator("early-cancel");
  const task = translator.translateBatch([{ id: "1", text: "Hello" }], { taskId: "task-1" });
  translator.cancelTranslation("task-1");
  settingsRead.resolve();
  await assert.rejects(task, /翻译已取消/);
  assert.equal(fetchCalls, 0);
});

test("clearing cache prevents an in-flight translation from repopulating it", async () => {
  const responseReady = deferred();
  const values = installChromeStorage({});
  globalThis.fetch = async () => {
    await responseReady.promise;
    return {
      ok: true,
      text: async () => JSON.stringify({
        choices: [{ message: { content: '[{"id":"1","translation":"你好"}]' } }]
      })
    };
  };
  const translator = await loadTranslator("cache-generation");
  const translation = translator.translateBatch([{ id: "1", text: "Hello" }]);
  await translator.clearTranslationCache();
  responseReady.resolve();
  await translation;
  assert.equal(values.translationCache, undefined);
});

test("concurrent batches for one task are all cancelled together", async () => {
  const values = installChromeStorage({});
  const pendingFetches = [];
  let fetchCalls = 0;
  globalThis.fetch = async (_url, options) => {
    fetchCalls += 1;
    const body = JSON.parse(options.body);
    await new Promise((resolve) => {
      pendingFetches.push({ body, signal: options.signal, resolve });
    });
    return {
      ok: true,
      text: async () => JSON.stringify({
        choices: [{
          message: {
            content: JSON.stringify(body.messages?.[1] ? JSON.parse(body.messages[1].content).map((item) => ({ id: item.id, translation: `译文-${item.id}` })) : [])
          }
        }]
      })
    };
  };

  const translator = await loadTranslator("parallel-cancel");
  const first = translator.translateBatch([{ id: "1", text: "Hello" }], { taskId: "parallel-task" });
  const second = translator.translateBatch([{ id: "2", text: "World" }], { taskId: "parallel-task" });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(fetchCalls, 2);
  translator.cancelTranslation("parallel-task");
  pendingFetches.forEach((fetch) => fetch.resolve());
  await Promise.all([
    assert.rejects(first, /翻译已取消/),
    assert.rejects(second, /翻译已取消/)
  ]);
  assert.equal(values.translationCache, undefined);
});
