import {
  DEFAULT_SETTINGS,
  fetchLatestRelease,
  getSettings,
  INDEX_ENDPOINT,
  INDEX_MODEL,
  isNewerVersion,
  saveSettings
} from "../shared/constants.js";

const form = document.querySelector("#settings-form");
const status = document.querySelector("#status");
const releaseLink = document.querySelector("#release-link");
const downloadLink = document.querySelector("#download-link");
const checkUpdateButton = document.querySelector("#check-update");

function fillForm(settings) {
  for (const [key, value] of Object.entries(settings)) {
    const field = form.elements.namedItem(key);
    if (field) field.value = value;
  }
}

function toggleProvider() {
  const isIndex = form.elements.provider.value === "index";
  document.querySelector("#index-notice").hidden = !isIndex;
  document.querySelector("#custom-fields").hidden = isIndex;
  if (isIndex) {
    form.elements.endpoint.value = INDEX_ENDPOINT;
    form.elements.model.value = INDEX_MODEL;
    form.elements.apiKey.value = "";
  }
}

function collectSettings() {
  return Object.fromEntries(new FormData(form).entries());
}

async function requestCustomHostPermission(endpoint) {
  const url = new URL(endpoint);
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("自定义接口仅支持 HTTP 或 HTTPS 地址。");
  }
  const origin = `${url.protocol}//${url.host}/*`;
  const granted = await chrome.permissions.request({ origins: [origin] });
  if (!granted) throw new Error("未授予自定义接口的站点访问权限。");
}

form.elements.provider.addEventListener("change", toggleProvider);

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const data = collectSettings();
    if (data.provider === "custom") await requestCustomHostPermission(data.endpoint);
    await saveSettings(data);
    status.textContent = "设置已保存。";
    status.classList.remove("error");
  } catch (error) {
    status.textContent = error.message;
    status.classList.add("error");
  }
});

document.querySelector("#test-service").addEventListener("click", async () => {
  const button = document.querySelector("#test-service");
  button.disabled = true;
  status.textContent = "正在测试……";
  try {
    const data = collectSettings();
    if (data.provider === "custom") await requestCustomHostPermission(data.endpoint);
    const response = await chrome.runtime.sendMessage({
      type: "TRANSLATE_TEXT",
      text: "Hello, world!",
      overrides: data
    });
    if (!response?.ok) throw new Error(response?.message || "连接失败。");
    status.textContent = `连接成功：${response.translation}`;
    status.classList.remove("error");
  } catch (error) {
    status.textContent = error.message;
    status.classList.add("error");
  } finally {
    button.disabled = false;
  }
});

document.querySelector("#clear-cache").addEventListener("click", async () => {
  const response = await chrome.runtime.sendMessage({ type: "CLEAR_TRANSLATION_CACHE" });
  status.textContent = response?.ok ? "缓存已清空。" : response?.message || "清空缓存失败。";
  status.classList.toggle("error", !response?.ok);
});

checkUpdateButton.addEventListener("click", async () => {
  checkUpdateButton.disabled = true;
  status.textContent = "正在检查更新……";
  releaseLink.hidden = true;
  downloadLink.hidden = true;
  try {
    const currentVersion = chrome.runtime.getManifest().version;
    const release = await fetchLatestRelease();
    releaseLink.href = release.releaseUrl;
    downloadLink.href = release.downloadUrl;
    downloadLink.textContent = `下载 ${release.assetName}`;
    releaseLink.hidden = false;
    if (isNewerVersion(release.version, currentVersion)) {
      downloadLink.hidden = false;
      status.textContent = `发现新版本 ${release.tagName}。请下载 ZIP，解压后在扩展页重新加载。`;
    } else {
      status.textContent = "当前已是最新版本。";
    }
    status.classList.remove("error");
  } catch (error) {
    status.textContent = error.message;
    status.classList.add("error");
  } finally {
    checkUpdateButton.disabled = false;
  }
});

fillForm({ ...DEFAULT_SETTINGS, ...(await getSettings()) });
toggleProvider();
