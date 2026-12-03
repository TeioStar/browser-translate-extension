import { readFile } from "node:fs/promises";

const manifest = JSON.parse(await readFile(new URL("../manifest.json", import.meta.url), "utf8"));
const packageMetadata = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const constantsSource = await readFile(new URL("../src/shared/constants.js", import.meta.url), "utf8");
const requiredFiles = [
  "src/background/service-worker.js",
  "src/shared/protocol.js",
  "src/shared/translator.js",
  "src/content-script.js",
  "src/content-style.css",
  "src/popup/popup.html",
  "src/popup/popup.js",
  "src/options/options.html",
  "src/options/options.js"
];

if (manifest.manifest_version !== 3) throw new Error("manifest_version 必须为 3");
if (!/^\d+\.\d+\.\d+$/.test(manifest.version)) throw new Error("version 必须使用 X.Y.Z 数字版本格式");
if (packageMetadata.version !== manifest.version) throw new Error("package.json 与 manifest.json 的版本必须一致");
if (manifest.content_scripts) throw new Error("页面脚本必须由 activeTab 按需注入，不能常驻所有网页");
if (!manifest.permissions.includes("declarativeNetRequest")) throw new Error("缺少 Index 直连所需的 declarativeNetRequest 权限");
if (manifest.permissions.includes("tabs")) throw new Error("activeTab 已足够，不应申请常驻 tabs 权限");
if (manifest.host_permissions.some((value) => value === "<all_urls>")) throw new Error("不得申请固定 <all_urls> 权限");
if (!manifest.host_permissions.includes("https://index-translate.bilibili.com/*")) throw new Error("缺少 Index API 主机权限");
if (!constantsSource.includes('"https://api.github.com/repos/TeioStar/browser-translate-extension/releases/latest"')) throw new Error("GitHub Release 检查必须固定到当前仓库");
if (!manifest.host_permissions.includes("https://api.github.com/*")) throw new Error("缺少固定 GitHub API 主机权限");
for (const file of requiredFiles) await readFile(new URL(`../${file}`, import.meta.url));
console.log(`校验通过：Manifest V${manifest.manifest_version}，${requiredFiles.length} 个核心文件存在。`);
