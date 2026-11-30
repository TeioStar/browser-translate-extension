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
