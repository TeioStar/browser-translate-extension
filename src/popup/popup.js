import { getSettings } from "../shared/constants.js";

const targetLanguage = document.querySelector("#target-language");
const translatePageButton = document.querySelector("#translate-page");
const taskCard = document.querySelector("#task-card");
const taskLabel = document.querySelector("#task-label");
const taskCount = document.querySelector("#task-count");
const progressBar = document.querySelector("#progress-bar");
const displayModes = document.querySelector("#display-modes");
const source = document.querySelector("#source");
const translateTextButton = document.querySelector("#translate-text");
const result = document.querySelector("#result");
const status = document.querySelector("#status");
let activeTabId = null;
const settings = await getSettings();

function showStatus(message, isError = false) {
  status.textContent = message;
  status.classList.toggle("error", isError);
}

function renderPageState(pageState) {
  if (!pageState) return;
  const visible = pageState.status !== "idle" || pageState.hasTranslations;
  taskCard.hidden = !visible;
  displayModes.hidden = !pageState.hasTranslations;
  translatePageButton.disabled = pageState.status === "running";
  translatePageButton.textContent = pageState.hasTranslations ? "重新翻译当前页面" : "翻译当前页面";
  taskLabel.textContent = pageState.message || "等待开始";
  taskCount.textContent = pageState.total ? `${pageState.completed}/${pageState.total}` : "";
  progressBar.style.width = `${pageState.total ? Math.round((pageState.completed / pageState.total) * 100) : 0}%`;
  document.querySelector("#cancel-page").hidden = pageState.status !== "running";
  const selectedMode = document.querySelector(`input[name='display-mode'][value='${pageState.mode || "bilingual"}']`);
  if (selectedMode) selectedMode.checked = true;
  if (pageState.status === "error") showStatus(pageState.message, true);
}

async function sendToPage(message) {
  if (!activeTabId) throw new Error("无法访问当前标签页。");
  const ensured = await chrome.runtime.sendMessage({ type: "ENSURE_PAGE_CLIENT", tabId: activeTabId });
  if (!ensured?.ok) throw new Error(ensured?.message || "当前页面不支持注入翻译功能。");
  return chrome.tabs.sendMessage(activeTabId, message);
}

async function refreshPageState() {
  try {
    const response = await sendToPage({ type: "GET_PAGE_STATE" });
    if (response?.ok) renderPageState(response.state);
  } catch (error) {
    translatePageButton.disabled = true;
    showStatus(error.message.includes("Cannot access") ? "浏览器内部页面不能翻译。" : error.message, true);
  }
}

document.querySelector("#open-options").addEventListener("click", () => chrome.runtime.openOptionsPage());

translatePageButton.addEventListener("click", async () => {
  translatePageButton.disabled = true;
  showStatus("正在提取页面正文……");
  try {
    const response = await sendToPage({
      type: "START_PAGE_TRANSLATION",
      options: { targetLanguage: targetLanguage.value, batchSize: settings.batchSize, mode: "bilingual" }
    });
    if (!response?.ok) throw new Error(response?.message || "页面翻译失败。");
    renderPageState(response.state);
    showStatus("页面翻译完成。");
  } catch (error) {
    showStatus(error.message, true);
  } finally {
    translatePageButton.disabled = false;
  }
});

document.querySelector("#cancel-page").addEventListener("click", async () => {
  const response = await sendToPage({ type: "CANCEL_PAGE_TRANSLATION" });
  renderPageState(response.state);
});

document.querySelector("#restore-page").addEventListener("click", async () => {
  const response = await sendToPage({ type: "RESTORE_PAGE" });
  renderPageState(response.state);
  showStatus("页面已还原。");
});

displayModes.addEventListener("change", async (event) => {
  if (event.target.name !== "display-mode") return;
  const response = await sendToPage({ type: "SET_DISPLAY_MODE", mode: event.target.value });
  renderPageState(response.state);
});

translateTextButton.addEventListener("click", async () => {
  const text = source.value.trim();
  if (!text) return showStatus("请输入需要翻译的文字。", true);
  translateTextButton.disabled = true;
  showStatus("正在翻译文字……");
  try {
    const response = await chrome.runtime.sendMessage({
      type: "TRANSLATE_TEXT",
      text,
      overrides: { targetLanguage: targetLanguage.value }
    });
    if (!response?.ok) throw new Error(response?.message || "翻译失败。");
    result.textContent = response.translation;
    result.hidden = false;
    showStatus("文字翻译完成。");
  } catch (error) {
    showStatus(error.message, true);
  } finally {
    translateTextButton.disabled = false;
  }
});

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "PAGE_TRANSLATION_STATE") renderPageState(message.state);
});

targetLanguage.value = settings.targetLanguage;
document.querySelector("#provider-name").textContent = settings.provider === "index" ? "Index-Translate 免费服务" : settings.model;
document.querySelector("#provider-detail").textContent = settings.provider === "index"
  ? "内容将发送到哔哩哔哩 Index 公网接口"
  : `内容将发送到 ${new URL(settings.endpoint).host}`;
const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
activeTabId = tab?.id || null;
await refreshPageState();
