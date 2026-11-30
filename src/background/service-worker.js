import { INDEX_ENDPOINT } from "../shared/constants.js";
import { cancelTranslation, clearTranslationCache, translateBatch, translateText } from "../shared/translator.js";

const MENU_ID = "translate-selection";
const INDEX_RULE_ID = 1;

async function configureIndexRequestRule() {
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [INDEX_RULE_ID],
    addRules: [{
      id: INDEX_RULE_ID,
      priority: 1,
      action: {
        type: "modifyHeaders",
        requestHeaders: [{ header: "Origin", operation: "remove" }]
      },
      condition: {
        requestDomains: ["index-translate.bilibili.com"],
        initiatorDomains: [chrome.runtime.id],
        resourceTypes: ["xmlhttprequest"]
      }
    }]
  });
}

async function ensurePageClient(tabId) {
  try {
    await chrome.tabs.sendMessage(tabId, { type: "PING" });
  } catch {
    await chrome.scripting.insertCSS({ target: { tabId }, files: ["src/content-style.css"] });
    await chrome.scripting.executeScript({ target: { tabId }, files: ["src/content-script.js"] });
  }
}

chrome.runtime.onInstalled.addListener(() => {
  configureIndexRequestRule().catch(console.error);
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: MENU_ID, title: "使用轻译翻译选中文本", contexts: ["selection"] });
  });
});

chrome.runtime.onStartup.addListener(configureIndexRequestRule);

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU_ID || !info.selectionText || !tab?.id) {
    return;
  }

  try {
    await ensurePageClient(tab.id);
    const translation = await translateText(info.selectionText);
    await chrome.tabs.sendMessage(tab.id, {
      type: "SHOW_TRANSLATION",
      source: info.selectionText,
      translation
    });
  } catch (error) {
    await chrome.tabs.sendMessage(tab.id, { type: "SHOW_TRANSLATION_ERROR", message: error.message }).catch(() => {});
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "TRANSLATE_TEXT") {
    translateText(message.text, message.overrides)
      .then((translation) => sendResponse({ ok: true, translation }))
      .catch((error) => sendResponse({ ok: false, message: error.message }));
    return true;
  }
  if (message?.type === "TRANSLATE_BATCH") {
    translateBatch(message.items, { ...message.overrides, taskId: message.taskId })
      .then((items) => sendResponse({ ok: true, items }))
      .catch((error) => sendResponse({ ok: false, message: error.message }));
    return true;
  }
  if (message?.type === "CANCEL_TRANSLATION_TASK") {
    cancelTranslation(message.taskId);
    sendResponse({ ok: true });
    return false;
  }
  if (message?.type === "CLEAR_TRANSLATION_CACHE") {
    clearTranslationCache()
      .then(() => sendResponse({ ok: true }))
      .catch((error) => sendResponse({ ok: false, message: error.message }));
    return true;
  }
  if (message?.type === "ENSURE_PAGE_CLIENT") {
    ensurePageClient(message.tabId)
      .then(() => sendResponse({ ok: true }))
      .catch((error) => sendResponse({ ok: false, message: error.message }));
    return true;
  }
  if (message?.type === "GET_INDEX_RULE_STATUS") {
    chrome.declarativeNetRequest.getDynamicRules().then((rules) => {
      sendResponse({ ok: true, enabled: rules.some((rule) => rule.id === INDEX_RULE_ID), endpoint: INDEX_ENDPOINT });
    });
    return true;
  }
  return false;
});

configureIndexRequestRule().catch(console.error);
