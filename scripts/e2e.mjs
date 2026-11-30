import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { INDEX_ENDPOINT } from "../src/shared/constants.js";
import { createMockIndexResponse } from "./e2e/mock-index-api.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const extensionPath = path.resolve(process.env.EXTENSION_PATH || root);
const chromePath = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const debugPort = Number(process.env.CHROME_DEBUG_PORT || 9348);
const requestedMode = process.argv.find((argument) => argument === "--mock" || argument === "--live");
const e2eMode = requestedMode === "--mock" ? "mock" : "live";
const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
let chromeStderr = "";

class CdpClient {
  constructor(url) {
    this.socket = new WebSocket(url);
    this.nextId = 0;
    this.pending = new Map();
    this.consoleErrors = [];
    this.eventErrors = [];
    this.eventHandlers = new Map();
    this.activeEvents = new Set();
    this.ready = new Promise((resolve, reject) => {
      this.socket.onopen = resolve;
      this.socket.onerror = reject;
    });
    this.socket.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.id && this.pending.has(message.id)) {
        const pending = this.pending.get(message.id);
        this.pending.delete(message.id);
        clearTimeout(pending.timer);
        if (message.error) pending.reject(new Error(`${message.error.message}: ${message.error.data || ""}`));
        else pending.resolve(message.result);
        return;
      }
      if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") {
        this.consoleErrors.push(message.params.args.map((argument) => argument.value ?? argument.description).join(" "));
      }
      if (message.method === "Runtime.exceptionThrown") {
        this.consoleErrors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
      }
      for (const handler of this.eventHandlers.get(message.method) || []) {
        const task = Promise.resolve()
          .then(() => handler(message.params))
          .catch((error) => {
            this.eventErrors.push(`${message.method}: ${error.stack || error.message}`);
          })
          .finally(() => this.activeEvents.delete(task));
        this.activeEvents.add(task);
      }
    };
  }

  on(method, handler) {
    const handlers = this.eventHandlers.get(method) || [];
    handlers.push(handler);
    this.eventHandlers.set(method, handlers);
  }

  async waitForEvents() {
    while (this.activeEvents.size) {
      await Promise.all([...this.activeEvents]);
    }
  }

  send(method, params = {}, timeout = 60_000) {
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (!this.pending.has(id)) return;
        this.pending.delete(id);
        reject(new Error(`CDP 调用超时：${method}`));
      }, timeout);
      this.pending.set(id, { resolve, reject, timer });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const response = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (response.exceptionDetails) {
      throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
    }
    return response.result.value;
  }

  close() {
    this.socket.close();
  }
}

async function installMockIndexApi(listTargets, clients) {
  const target = await waitFor(
    async () => (await listTargets()).find((candidate) => (
      candidate.type === "service_worker" && candidate.url.endsWith("/src/background/service-worker.js")
    )),
    "连接扩展 Service Worker"
  );
  const serviceWorker = new CdpClient(target.webSocketDebuggerUrl);
  clients.push(serviceWorker);
  await serviceWorker.ready;
  await serviceWorker.send("Runtime.enable");

  const requests = [];
  const unexpectedRequests = [];
  serviceWorker.on("Fetch.requestPaused", async ({ requestId, request }) => {
    if (request.url !== INDEX_ENDPOINT || request.method !== "POST") {
      unexpectedRequests.push({ method: request.method, url: request.url });
      await serviceWorker.send("Fetch.failRequest", {
        requestId,
        errorReason: "BlockedByClient"
      });
      return;
    }
    const response = createMockIndexResponse(request.postData);
    requests.push({
      method: request.method,
      url: request.url,
      statusCode: response.statusCode
    });
    await sleep(100);
    try {
      await serviceWorker.send("Fetch.fulfillRequest", {
        requestId,
        responseCode: response.statusCode,
        responseHeaders: [
          { name: "Content-Type", value: "application/json; charset=utf-8" },
          { name: "Access-Control-Allow-Origin", value: "*" }
        ],
        body: Buffer.from(JSON.stringify(response.payload)).toString("base64")
      });
    } catch (error) {
      if (!error.message.includes("Invalid InterceptionId")) throw error;
    }
  });
  await serviceWorker.send("Fetch.enable", {
    patterns: [
      { urlPattern: "http://*/*", requestStage: "Request" },
      { urlPattern: "https://*/*", requestStage: "Request" }
    ]
  });
  return { requests, unexpectedRequests };
}

async function fetchJson(url, attempts = 100) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return response.json();
    } catch {}
    await sleep(200);
  }
  throw new Error(`等待调试端点超时：${url}`);
}

async function waitFor(check, description, timeout = 30_000) {
  const deadline = Date.now() + timeout;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const result = await check();
      if (result) return result;
    } catch (error) {
      lastError = error;
    }
    await sleep(250);
  }
  throw new Error(`等待超时：${description}${lastError ? `（${lastError.message}）` : ""}`);
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`PASS ${message}`);
}

async function startFixtureServer() {
  const article = await readFile(path.join(root, "fixtures/article.html"));
  const longArticle = Buffer.from(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Cancellation Fixture</title></head><body><main><article><h1>Cancellation should stop a running translation task</h1>${Array.from({ length: 32 }, (_, index) => `<p>Paragraph ${index + 1} contains enough unique English text to exercise cancellation while translation requests are still running.</p>`).join("")}</article></main></body></html>`);
  const server = createServer((request, response) => {
    const body = request.url?.startsWith("/long") ? longArticle : article;
    response.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store"
    });
    response.end(body);
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return { server, port: server.address().port };
}

async function main() {
  const profile = await mkdtemp(path.join(os.tmpdir(), "lite-translate-e2e-"));
  const { server, port } = await startFixtureServer();
  const chrome = spawn(chromePath, [
    `--user-data-dir=${profile}`,
    `--remote-debugging-port=${debugPort}`,
    "--enable-unsafe-extension-debugging",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-component-update",
    ...(e2eMode === "mock" ? ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"] : []),
    "--window-size=1280,900",
    "about:blank"
  ], { stdio: ["ignore", "ignore", "pipe"] });
  chrome.stderr.on("data", (chunk) => {
    chromeStderr = `${chromeStderr}${chunk}`.slice(-8_000);
  });
  chrome.on("error", (error) => {
    chromeStderr = `${chromeStderr}\nChrome 启动失败：${error.message}`.slice(-8_000);
  });
  const clients = [];

  try {
    const version = await fetchJson(`http://127.0.0.1:${debugPort}/json/version`);
    const browser = new CdpClient(version.webSocketDebuggerUrl);
    clients.push(browser);
    await browser.ready;
    const { id: extensionId } = await browser.send("Extensions.loadUnpacked", { path: extensionPath });
    assert(Boolean(extensionId), "扩展通过 CDP 加载成功");

    const listTargets = () => fetchJson(`http://127.0.0.1:${debugPort}/json/list`);
    const mockTraffic = e2eMode === "mock" ? await installMockIndexApi(listTargets, clients) : null;
    const findTargetInfo = async (predicate, includeTabs = false) => {
      const params = includeTabs ? {
        filter: [
          { type: "tab", exclude: false },
          { type: "page", exclude: false },
          { type: "service_worker", exclude: false },
          { type: "other", exclude: false },
          { exclude: true }
        ]
      } : {};
      const { targetInfos } = await browser.send("Target.getTargets", params);
      return targetInfos.find(predicate);
    };
    const openPage = async (url) => {
      await browser.send("Target.createTarget", { url });
      const targetInfo = await waitFor(
        () => findTargetInfo((candidate) => candidate.type === "page" && candidate.url.startsWith(url)),
        `查找标签页 ${url}`
      );
      await browser.send("Target.activateTarget", { targetId: targetInfo.targetId });
      const target = await waitFor(
        async () => (await listTargets()).find((candidate) => candidate.url.startsWith(url)),
        `打开页面 ${url}`
      );
      const page = new CdpClient(target.webSocketDebuggerUrl);
      clients.push(page);
      await page.ready;
      await page.send("Runtime.enable");
      await page.send("Page.enable");
      await waitFor(() => page.evaluate("document.readyState === 'complete'"), `页面加载 ${url}`);
      const tabInfo = await waitFor(
        () => findTargetInfo((candidate) => candidate.type === "tab" && candidate.url.startsWith(url), true),
        `查找浏览器标签 ${url}`
      );
      return { page, targetId: tabInfo.targetId, pageTargetId: targetInfo.targetId };
    };

    const navigateExistingTab = async (url) => {
      const targetInfo = await waitFor(
        () => findTargetInfo((candidate) => candidate.type === "page" && candidate.url === "about:blank"),
        "查找 Chrome 初始标签页"
      );
      const target = await waitFor(
        async () => (await listTargets()).find((candidate) => candidate.id === targetInfo.targetId),
        "连接 Chrome 初始标签页"
      );
      const page = new CdpClient(target.webSocketDebuggerUrl);
      clients.push(page);
      await page.ready;
      await page.send("Runtime.enable");
      await page.send("Page.enable");
      await page.send("Page.navigate", { url });
      await waitFor(() => page.evaluate("document.readyState === 'complete'"), `页面加载 ${url}`);
      await browser.send("Target.activateTarget", { targetId: targetInfo.targetId });
      const tabInfo = await waitFor(
        () => findTargetInfo((candidate) => candidate.type === "tab" && candidate.url.startsWith(url), true),
        `查找浏览器标签 ${url}`
      );
      return { page, targetId: tabInfo.targetId, pageTargetId: targetInfo.targetId };
    };

    const fixtureUrl = `http://127.0.0.1:${port}/article.html`;
    const fixture = await navigateExistingTab(fixtureUrl);
    await browser.send("Extensions.triggerAction", { id: extensionId, targetId: fixture.targetId });
    const popupTarget = await waitFor(
      async () => (await listTargets()).find((target) => target.url === `chrome-extension://${extensionId}/src/popup/popup.html`),
      "打开扩展工具栏弹窗"
    );
    const popup = new CdpClient(popupTarget.webSocketDebuggerUrl);
    clients.push(popup);
    await popup.ready;
    await popup.send("Runtime.enable");
    await popup.send("Page.enable");
    await waitFor(() => popup.evaluate("document.readyState === 'complete' && !document.querySelector('#translate-page').disabled"), "弹窗初始化");
    const popupText = await popup.evaluate("document.body.innerText");
    assert(popupText.includes("双语阅读当前页面"), "工具栏弹窗正常渲染");

    const ruleStatus = await popup.evaluate("chrome.runtime.sendMessage({type:'GET_INDEX_RULE_STATUS'})");
    assert(ruleStatus?.ok && ruleStatus.enabled, "Index Origin 移除规则已启用");

    const quickTranslation = await popup.evaluate(`chrome.runtime.sendMessage({
      type: "TRANSLATE_TEXT",
      text: "Browser extension test.",
      overrides: { targetLanguage: "简体中文" }
    })`);
    assert(
      quickTranslation?.ok && /[\u3400-\u9fff]/.test(quickTranslation.translation),
      e2eMode === "mock" ? "Mock Index 翻译请求成功" : "Index 真实翻译请求成功"
    );

    await popup.evaluate("document.querySelector('#translate-page').click(); true");
    try {
      await waitFor(
        () => fixture.page.evaluate("document.querySelectorAll('.lite-translate-result').length >= 4"),
        "整页翻译插入译文",
        60_000
      );
      await waitFor(
        () => fixture.page.evaluate("['completed', 'error'].includes(document.querySelector('#lite-translate-panel')?.dataset.status)"),
        "整页翻译任务结束",
        60_000
      );
    } catch (error) {
      const diagnostics = {
        popupStatus: await popup.evaluate("document.querySelector('#status').textContent"),
        popupTask: await popup.evaluate("document.querySelector('#task-label').textContent"),
        pagePanel: await fixture.page.evaluate("document.querySelector('#lite-translate-panel')?.innerText || ''"),
        injected: await fixture.page.evaluate("Boolean(globalThis.__liteTranslateLoaded)"),
        translations: await fixture.page.evaluate("document.querySelectorAll('.lite-translate-result').length")
      };
      throw new Error(`${error.message}；诊断：${JSON.stringify(diagnostics)}`);
    }
    const translatedState = await fixture.page.evaluate(`({
      translations: document.querySelectorAll('.lite-translate-result').length,
      code: document.querySelector('pre code').textContent,
      nav: document.querySelector('nav').textContent,
      panel: document.querySelector('#lite-translate-panel')?.innerText || '',
      mode: document.documentElement.dataset.liteTranslateMode,
      sourceCount: document.querySelectorAll('[data-lite-translate-source]').length
    })`);
    assert(translatedState.translations >= 4, "正文生成多段双语译文");
    assert(translatedState.code.includes("This code must not be translated"), "代码块未被改写");
    assert(translatedState.nav === "Home Documentation Download", "导航内容未被改写");
    assert(translatedState.panel.includes("翻译完成"), `页面状态面板显示完成：${translatedState.panel}`);
    assert(translatedState.mode === "bilingual", "默认显示模式为双语");
    assert(translatedState.sourceCount === translatedState.translations, "原文与译文节点一一对应");

    const protectedTranslation = await fixture.page.evaluate(`Array.from(document.querySelectorAll('p')).find((node) => node.textContent.includes('https://example.com/docs'))?.nextElementSibling?.textContent || ''`);
    assert(protectedTranslation.includes("https://example.com/docs"), "译文保留受保护 URL");
    assert(protectedTranslation.includes("npm install example"), "译文保留内联代码");
    const placeholderTranslation = await fixture.page.evaluate(`Array.from(document.querySelectorAll('p')).find((node) => node.textContent.includes('{name}'))?.nextElementSibling?.textContent || ''`);
    assert(["{name}", "{0}", "%s", "{{account}}", "\${region}"].every((token) => placeholderTranslation.includes(token)), "译文保留常见占位符");
    const repeatedTranslations = await fixture.page.evaluate(`Array.from(document.querySelectorAll('p.repeatable')).filter((node) => node.nextElementSibling?.classList.contains('lite-translate-result')).length`);
    assert(repeatedTranslations === 2, "重复正文节点分别生成译文");
    const structure = await fixture.page.evaluate(`({
      listValid: document.querySelector('ul > li')?.querySelector(':scope > .lite-translate-result') !== null && document.querySelector('ul > .lite-translate-result') === null,
      tableValid: document.querySelector('tr > td')?.querySelector(':scope > .lite-translate-result') !== null && document.querySelector('tr > .lite-translate-result') === null
    })`);
    assert(structure.listValid && structure.tableValid, "列表和表格使用合法嵌入结构");

    await popup.evaluate(`chrome.storage.local.set({settings:{
      provider: "index",
      endpoint: "https://index-translate.bilibili.com/v1/chat/completions",
      apiKey: "",
      model: "unreachable",
      targetLanguage: "日本語",
      prompt: "translate",
      batchSize: 8,
      cacheDays: 7
    }})`);
    await popup.evaluate("document.querySelector('#translate-page').click(); true");
    await waitFor(() => fixture.page.evaluate("document.querySelector('#lite-translate-panel')?.dataset.status === 'error'"), "重新翻译失败");
    const failedRetranslationCount = await fixture.page.evaluate("document.querySelectorAll('.lite-translate-result').length");
    assert(failedRetranslationCount === 0, "重新翻译失败时清除旧目标语言译文");
    await popup.evaluate("chrome.storage.local.remove('settings')");
    await popup.evaluate("document.querySelector('#translate-page').click(); true");
    await waitFor(() => fixture.page.evaluate("document.querySelector('#lite-translate-panel')?.dataset.status === 'completed'"), "失败后恢复 Index 翻译", 60_000);
    const recoveredTranslationCount = await fixture.page.evaluate("document.querySelectorAll('.lite-translate-result').length");
    assert(recoveredTranslationCount === 11, "失败后可恢复完整页面翻译");

    await popup.evaluate("document.querySelector(`input[name='display-mode'][value='original']`).click(); true");
    await waitFor(() => fixture.page.evaluate("getComputedStyle(document.querySelector('.lite-translate-result')).display === 'none'"), "切换仅原文模式");
    assert(true, "仅原文模式生效");
    await popup.evaluate("document.querySelector(`input[name='display-mode'][value='translated']`).click(); true");
    await waitFor(() => fixture.page.evaluate("getComputedStyle(document.querySelector('[data-lite-translate-source]')).display === 'none'"), "切换仅译文模式");
    assert(true, "仅译文模式生效");
    await popup.evaluate("document.querySelector(`input[name='display-mode'][value='bilingual']`).click(); true");

    await popup.evaluate("document.querySelector('#translate-page').click(); true");
    await sleep(500);
    const repeated = await waitFor(
      async () => {
        const taskLabel = await popup.evaluate("document.querySelector('#task-label').textContent");
        if (!taskLabel.includes("缓存命中")) return null;
        const total = Number((await popup.evaluate("document.querySelector('#task-count').textContent")).split("/")[1]);
        const cached = Number(taskLabel.match(/缓存命中 (\d+) 段/)?.[1] || 0);
        const count = await fixture.page.evaluate("document.querySelectorAll('.lite-translate-result').length");
        return count === total ? { total, cached } : null;
      },
      "重复翻译命中缓存"
    );
    assert(repeated.cached === repeated.total && repeated.total > 0, "重复翻译全部命中本地缓存");
    const repeatedState = await fixture.page.evaluate(`({
      count: document.querySelectorAll('.lite-translate-result').length,
      ids: Array.from(document.querySelectorAll('.lite-translate-result')).map((node) => node.dataset.sourceId),
      sources: Array.from(document.querySelectorAll('[data-lite-translate-source]')).map((node) => node.dataset.liteTranslateSourceId)
    })`);
    assert(repeatedState.count === repeated.total, `重复翻译没有残留重复节点：${JSON.stringify({ repeated, repeatedState })}`);

    await popup.evaluate("document.querySelector('#restore-page').click(); true");
    await waitFor(() => fixture.page.evaluate("document.querySelectorAll('.lite-translate-result').length === 0"), "还原页面");
    const restoreCheck = await fixture.page.evaluate(`({
      translations: document.querySelectorAll('.lite-translate-result').length,
      sources: document.querySelectorAll('[data-lite-translate-source]').length,
      mode: document.documentElement.dataset.liteTranslateMode || '',
      panel: Boolean(document.querySelector('#lite-translate-panel'))
    })`);
    assert(restoreCheck.translations === 0 && restoreCheck.sources === 0 && !restoreCheck.mode && !restoreCheck.panel, "还原清除译文、源标记、显示模式和状态面板");

    await popup.evaluate("chrome.storage.local.set({settings:{batchSize:1}})");
    const popupTargetInfo = await findTargetInfo((candidate) => candidate.url === popupTarget.url);
    if (popupTargetInfo) await browser.send("Target.closeTarget", { targetId: popupTargetInfo.targetId });
    const cancellationFixture = await openPage(`http://127.0.0.1:${port}/long.html`);
    await browser.send("Extensions.triggerAction", { id: extensionId, targetId: cancellationFixture.targetId });
    const cancellationPopupTarget = await waitFor(
      async () => (await listTargets()).find((target) => target.url === `chrome-extension://${extensionId}/src/popup/popup.html` && target.id !== popupTarget.id),
      "打开取消测试弹窗"
    );
    const cancellationPopup = new CdpClient(cancellationPopupTarget.webSocketDebuggerUrl);
    clients.push(cancellationPopup);
    await cancellationPopup.ready;
    await cancellationPopup.send("Runtime.enable");
    await waitFor(() => cancellationPopup.evaluate("document.readyState === 'complete' && !document.querySelector('#translate-page').disabled"), "取消测试弹窗初始化");
    await cancellationPopup.evaluate("document.querySelector('#translate-page').click(); true");
    await waitFor(() => cancellationFixture.page.evaluate("document.querySelector('#lite-translate-panel')?.dataset.status === 'running'"), "翻译任务进入运行状态");
    await cancellationPopup.evaluate("document.querySelector('#cancel-page').click(); true");
    const cancelledState = await waitFor(
      async () => {
        const text = await cancellationFixture.page.evaluate("document.querySelector('#lite-translate-panel')?.innerText || ''");
        if (!text.includes("已取消")) return null;
        return cancellationFixture.page.evaluate(`({
          completed: document.querySelectorAll('.lite-translate-result').length,
          message: document.querySelector('#lite-translate-panel .lite-translate-panel-status')?.textContent || ''
        })`);
      },
      "取消正在运行的翻译任务"
    );
    assert(cancelledState.completed < 33 && cancelledState.message.includes("已取消"), "取消保留已完成译文并停止剩余任务");
    await sleep(2_000);
    const stableCancelledState = await cancellationFixture.page.evaluate(`({
      completed: document.querySelectorAll('.lite-translate-result').length,
      message: document.querySelector('#lite-translate-panel .lite-translate-panel-status')?.textContent || ''
    })`);
    assert(stableCancelledState.completed === cancelledState.completed && stableCancelledState.message.includes("已取消"), "取消后译文数量和状态保持稳定");

    const options = await openPage(`chrome-extension://${extensionId}/src/options/options.html`);
    const optionsText = await options.page.evaluate("document.body.innerText");
    assert(optionsText.includes("翻译服务设置") && optionsText.includes("Index-Translate 免费公网服务"), "设置页正常渲染");

    await sleep(250);
    await Promise.all(clients.map((client) => client.waitForEvents()));
    if (mockTraffic) {
      assert(mockTraffic.requests.length > 0, "所有 Index 请求由本地 Mock 拦截，无公网依赖");
      assert(mockTraffic.requests.some((request) => request.statusCode === 200), "Mock 覆盖成功响应");
      assert(mockTraffic.requests.some((request) => request.statusCode === 400), "Mock 覆盖 Provider 错误响应");
      assert(mockTraffic.unexpectedRequests.length === 0, `Mock 模式没有未预期网络请求：${JSON.stringify(mockTraffic.unexpectedRequests)}`);
    }

    const errors = clients.flatMap((client) => [...client.consoleErrors, ...client.eventErrors]).filter(Boolean);
    assert(errors.length === 0, `浏览器控制台无错误${errors.length ? `：${errors.join(" | ")}` : ""}`);
  } finally {
    for (const client of clients) {
      try { client.close(); } catch {}
    }
    try {
      const version = await fetchJson(`http://127.0.0.1:${debugPort}/json/version`, 5);
      const browser = new CdpClient(version.webSocketDebuggerUrl);
      await browser.ready;
      await browser.send("Browser.close");
      browser.close();
    } catch {}
    chrome.kill("SIGTERM");
    await Promise.race([
      new Promise((resolve) => chrome.once("exit", resolve)),
      sleep(3_000)
    ]);
    await new Promise((resolve) => server.close(resolve));
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

main().catch((error) => {
  console.error(`E2E 失败：${error.stack || error.message}`);
  if (chromeStderr.trim()) console.error(`Chrome stderr：\n${chromeStderr.trim()}`);
  process.exitCode = 1;
});
