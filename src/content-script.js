(() => {
  if (globalThis.__liteTranslateLoaded) return;
  globalThis.__liteTranslateLoaded = true;

  const TRANSLATION_CLASS = "lite-translate-result";
  const SOURCE_WRAPPER_CLASS = "lite-translate-source-wrapper";
  const PANEL_ID = "lite-translate-panel";
  const SKIP_SELECTOR = [
    "script", "style", "noscript", "template", "svg", "canvas", "code", "pre", "kbd", "samp",
    "input", "textarea", "select", "option", "button", "nav", "footer", "aside",
    `[data-lite-translate]`, `.${TRANSLATION_CLASS}`, `.${SOURCE_WRAPPER_CLASS}`
  ].join(",");
  const BLOCK_SELECTOR = "h1,h2,h3,h4,h5,h6,p,li,blockquote,figcaption,td,th,dd,dt,article div,main div";
  const EMBEDDED_TAGS = new Set(["LI", "TD", "TH", "DT", "DD"]);
  const state = {
    status: "idle",
    total: 0,
    completed: 0,
    failed: 0,
    cached: 0,
    taskId: null,
    mode: "bilingual",
    message: ""
  };
  let cancelled = false;

  function isVisible(element) {
    const style = getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return false;
    return element.getClientRects().length > 0;
  }

  function hasOwnReadableText(element) {
    for (const node of element.childNodes) {
      if (node.nodeType === Node.TEXT_NODE && node.textContent.trim()) return true;
      if (node.nodeType === Node.ELEMENT_NODE && node.matches("span,a,strong,em,b,i,small,mark,time,q,cite") && node.textContent.trim()) return true;
    }
    return false;
  }

  function scoreText(text) {
    const letters = (text.match(/[A-Za-z\u00C0-\u024F\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g) || []).length;
    return letters / Math.max(text.length, 1);
  }

  function collectBlocks() {
    const root = document.querySelector("article, main, [role='main']") || document.body;
    const blocks = [];
    const usedIds = new Set();
    let nextId = 1;
    for (const element of root.querySelectorAll(BLOCK_SELECTOR)) {
      if (element.closest(SKIP_SELECTOR) || !isVisible(element)) continue;
      const sourceElement = element.querySelector(`:scope > .${SOURCE_WRAPPER_CLASS}`) || element;
      if (!hasOwnReadableText(sourceElement)) continue;
      const text = sourceElement.innerText.replace(/\s+/g, " ").trim();
      if (text.length < 8 || text.length > 1600 || scoreText(text) < 0.35) continue;
      if (sourceElement === element && [...element.children].some((child) => child.matches(BLOCK_SELECTOR) && child.innerText.trim() === text)) continue;
      const inlineCode = [...sourceElement.querySelectorAll("code,kbd,samp")]
        .map((node) => node.innerText.replace(/\s+/g, " ").trim())
        .filter(Boolean);
      let id = sourceElement.dataset.liteTranslateSourceId;
      while (!id || usedIds.has(id)) id = `block-${nextId++}`;
      usedIds.add(id);
      blocks.push({ id, element, sourceElement, originalText: text, inlineCode });
    }
    return blocks;
  }

  function protectText(text, inlineCode = []) {
    const tokens = [];
    const addToken = (match) => {
      const token = `__LT_TOKEN_${tokens.length}__`;
      tokens.push(match);
      return token;
    };
    let protectedText = text;
    for (const value of inlineCode) protectedText = protectedText.replaceAll(value, addToken);
    protectedText = protectedText.replace(
      /https?:\/\/\S+|`[^`]+`|\b[A-Za-z_$][\w$]*\([^)]*\)|\{\{[^}]+\}\}|\$\{[^}]+\}|\{(?:\d+|[A-Za-z_][\w.-]*)\}|%(?:\d+\$)?[a-z]/gi,
      addToken
    );
    return { text: protectedText, tokens };
  }

  function restoreTokens(text, tokens) {
    return tokens.reduce((result, token, index) => result.replaceAll(`__LT_TOKEN_${index}__`, token), text);
  }

  function preservesTokens(text, tokens) {
    return tokens.every((_token, index) => {
      const marker = `__LT_TOKEN_${index}__`;
      return text.split(marker).length === 2;
    });
  }

  function targetLanguageTag(targetLanguage) {
    return {
      "简体中文": "zh-CN",
      English: "en",
      "日本語": "ja",
      "한국어": "ko",
      Français: "fr"
    }[targetLanguage] || "und";
  }

  function insertTranslation(block, translation, languageTag) {
    let sourceElement = block.sourceElement;
    if (EMBEDDED_TAGS.has(block.element.tagName) && sourceElement === block.element) {
      sourceElement = document.createElement("div");
      sourceElement.className = SOURCE_WRAPPER_CLASS;
      while (block.element.firstChild) sourceElement.appendChild(block.element.firstChild);
      block.element.appendChild(sourceElement);
      block.element.dataset.liteTranslateHost = "true";
      block.sourceElement = sourceElement;
    }
    const previousSourceId = sourceElement.dataset.liteTranslateSourceId;
    if (previousSourceId) {
      document.querySelector(`.${TRANSLATION_CLASS}[data-source-id="${previousSourceId}"]`)?.remove();
    }
    const result = document.createElement("div");
    result.className = TRANSLATION_CLASS;
    result.dataset.liteTranslate = "result";
    result.dataset.sourceId = block.id;
    result.lang = languageTag;
    result.textContent = translation;
    if (sourceElement === block.element) sourceElement.insertAdjacentElement("afterend", result);
    else block.element.appendChild(result);
    sourceElement.dataset.liteTranslateSource = "true";
    sourceElement.dataset.liteTranslateSourceId = block.id;
  }

  function clearExistingTranslations() {
    document.querySelectorAll(`.${TRANSLATION_CLASS}`).forEach((node) => node.remove());
    document.querySelectorAll("[data-lite-translate-source]").forEach((node) => {
      delete node.dataset.liteTranslateSource;
      delete node.dataset.liteTranslateSourceId;
    });
  }

  function setMode(mode) {
    state.mode = mode;
    document.documentElement.dataset.liteTranslateMode = mode;
    return getPublicState();
  }

  function restorePage() {
    document.querySelectorAll(`.${TRANSLATION_CLASS}`).forEach((node) => node.remove());
    document.querySelectorAll("[data-lite-translate-source]").forEach((node) => {
      delete node.dataset.liteTranslateSource;
      delete node.dataset.liteTranslateSourceId;
    });
    document.querySelectorAll(`.${SOURCE_WRAPPER_CLASS}`).forEach((wrapper) => {
      const host = wrapper.parentElement;
      while (wrapper.firstChild) host.insertBefore(wrapper.firstChild, wrapper);
      wrapper.remove();
      delete host.dataset.liteTranslateHost;
    });
    delete document.documentElement.dataset.liteTranslateMode;
    document.querySelector("#lite-translate-selection")?.remove();
    document.getElementById(PANEL_ID)?.remove();
    cancelled = true;
    if (state.taskId) chrome.runtime.sendMessage({ type: "CANCEL_TRANSLATION_TASK", taskId: state.taskId });
    Object.assign(state, { status: "idle", total: 0, completed: 0, failed: 0, cached: 0, taskId: null, mode: "bilingual", message: "" });
    return getPublicState();
  }

  function getPublicState() {
    return { ...state, hasTranslations: document.querySelector(`.${TRANSLATION_CLASS}`) !== null };
  }

  function createPanel() {
    let panel = document.getElementById(PANEL_ID);
    if (panel) return panel;
    panel = document.createElement("aside");
    panel.id = PANEL_ID;
    panel.dataset.liteTranslate = "panel";
    panel.innerHTML = `
      <div class="lite-translate-panel-head">
        <strong>轻译</strong>
        <button type="button" data-action="close" aria-label="隐藏状态栏">×</button>
      </div>
      <div class="lite-translate-panel-status" data-role="status"></div>
      <div class="lite-translate-progress"><span data-role="progress"></span></div>
      <div class="lite-translate-panel-actions">
        <button type="button" data-action="cancel">取消</button>
        <button type="button" data-action="restore">还原页面</button>
      </div>`;
    panel.addEventListener("click", (event) => {
      const action = event.target.dataset.action;
      if (action === "close") panel.remove();
      if (action === "cancel") cancelCurrentTask();
      if (action === "restore") restorePage();
    });
    document.documentElement.appendChild(panel);
    return panel;
  }

  function updatePanel() {
    if (state.status === "idle" && !document.querySelector(`.${TRANSLATION_CLASS}`)) return;
    const panel = createPanel();
    const status = panel.querySelector("[data-role='status']");
    const progress = panel.querySelector("[data-role='progress']");
    const cancelButton = panel.querySelector("[data-action='cancel']");
    const percent = state.total ? Math.round((state.completed / state.total) * 100) : 0;
    status.textContent = state.message || `${state.completed} / ${state.total} 段`;
    progress.style.width = `${percent}%`;
    cancelButton.hidden = state.status !== "running";
    panel.dataset.status = state.status;
  }

  function notifyState() {
    updatePanel();
    chrome.runtime.sendMessage({ type: "PAGE_TRANSLATION_STATE", state: getPublicState() }).catch(() => {});
  }

  function cancelCurrentTask() {
    cancelled = true;
    if (state.taskId) chrome.runtime.sendMessage({ type: "CANCEL_TRANSLATION_TASK", taskId: state.taskId });
    state.status = "cancelled";
    state.message = `已取消，保留已完成的 ${state.completed} 段译文。`;
    notifyState();
  }

  async function startPageTranslation(options = {}) {
    if (state.status === "running") return getPublicState();
    const blocks = collectBlocks();
    if (!blocks.length) throw new Error("当前页面没有找到适合翻译的正文。");

    clearExistingTranslations();
    cancelled = false;
    state.status = "running";
    state.total = blocks.length;
    state.completed = 0;
    state.failed = 0;
    state.cached = 0;
    state.taskId = `page-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const taskId = state.taskId;
    const languageTag = targetLanguageTag(options.targetLanguage);
    state.message = `已找到 ${blocks.length} 个正文段落。`;
    setMode(options.mode || "bilingual");
    notifyState();

  const batchSize = Math.max(1, Math.min(Number(options.batchSize || 8), 12));
  const maxConcurrentBatches = 3;
  for (let offset = 0; offset < blocks.length && !cancelled; offset += batchSize * maxConcurrentBatches) {
    const wave = [];
    for (let waveOffset = 0; waveOffset < batchSize * maxConcurrentBatches && offset + waveOffset < blocks.length; waveOffset += batchSize) {
      const batch = blocks.slice(offset + waveOffset, offset + waveOffset + batchSize).map((block) => {
        const protectedValue = protectText(block.originalText, block.inlineCode);
        return { ...block, protectedText: protectedValue.text, tokens: protectedValue.tokens };
      });
      wave.push({
        batch,
        request: chrome.runtime.sendMessage({
          type: "TRANSLATE_BATCH",
          taskId,
          items: batch.map((block) => ({ id: block.id, text: block.protectedText })),
          overrides: { targetLanguage: options.targetLanguage }
        })
      });
    }
    const responses = await Promise.all(wave.map((entry) => entry.request));
    if (cancelled || state.taskId !== taskId) return getPublicState();
    for (const [index, response] of responses.entries()) {
      if (cancelled || state.taskId !== taskId) return getPublicState();
      const batch = wave[index].batch;
      if (!response?.ok) {
        state.failed += batch.length;
        state.status = "error";
        state.message = response?.message || "翻译失败。";
        notifyState();
        chrome.runtime.sendMessage({ type: "CANCEL_TRANSLATION_TASK", taskId }).catch(() => {});
        throw new Error(state.message);
      }
      for (const result of response.items) {
        if (cancelled || state.taskId !== taskId) return getPublicState();
        const block = batch.find((candidate) => candidate.id === result.id);
        if (!block || !block.element.isConnected) continue;
        if (!preservesTokens(result.translation, block.tokens)) {
          state.failed += 1;
          continue;
        }
        insertTranslation(block, restoreTokens(result.translation, block.tokens), languageTag);
        state.completed += 1;
        if (result.cached) state.cached += 1;
      }
      state.message = `正在翻译 ${state.completed} / ${state.total} 段`;
      notifyState();
    }
    }

    if (cancelled) return getPublicState();
    state.status = state.failed ? "error" : "completed";
    state.message = state.failed
      ? `翻译完成：成功 ${state.completed} 段，${state.failed} 段因结果不完整未插入。`
      : `翻译完成：${state.completed} 段${state.cached ? `，缓存命中 ${state.cached} 段` : ""}。`;
    state.taskId = null;
    notifyState();
    return getPublicState();
  }

  function showSelectionPanel({ source, translation, error }) {
    document.querySelector("#lite-translate-selection")?.remove();
    const panel = document.createElement("aside");
    panel.id = "lite-translate-selection";
    panel.dataset.liteTranslate = "selection";
    panel.innerHTML = `
      <button type="button" data-close aria-label="关闭">×</button>
      <strong>${error ? "翻译失败" : "选词翻译"}</strong>
      <div data-role="content"></div>`;
    const content = panel.querySelector("[data-role='content']");
    if (error) {
      content.className = "lite-translate-error";
      content.textContent = error;
    } else {
      const original = document.createElement("p");
      original.className = "lite-translate-source";
      original.textContent = source;
      const result = document.createElement("p");
      result.className = "lite-translate-selection-result";
      result.textContent = translation;
      content.append(original, result);
    }
    panel.querySelector("[data-close]").addEventListener("click", () => panel.remove());
    document.documentElement.appendChild(panel);
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "PING") {
      sendResponse({ ok: true });
      return false;
    }
    if (message?.type === "GET_PAGE_STATE") {
      sendResponse({ ok: true, state: getPublicState() });
      return false;
    }
    if (message?.type === "START_PAGE_TRANSLATION") {
      startPageTranslation(message.options)
        .then((current) => sendResponse({ ok: true, state: current }))
        .catch((error) => sendResponse({ ok: false, message: error.message, state: getPublicState() }));
      return true;
    }
    if (message?.type === "CANCEL_PAGE_TRANSLATION") {
      cancelCurrentTask();
      sendResponse({ ok: true, state: getPublicState() });
      return false;
    }
    if (message?.type === "RESTORE_PAGE") {
      sendResponse({ ok: true, state: restorePage() });
      return false;
    }
    if (message?.type === "SET_DISPLAY_MODE") {
      sendResponse({ ok: true, state: setMode(message.mode) });
      return false;
    }
    if (message?.type === "SHOW_TRANSLATION") showSelectionPanel(message);
    if (message?.type === "SHOW_TRANSLATION_ERROR") showSelectionPanel({ error: message.message });
    return false;
  });
})();
