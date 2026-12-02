# 轻译：双语网页翻译

[![CI](https://github.com/TeioStar/browser-translate-extension/actions/workflows/ci.yml/badge.svg)](https://github.com/TeioStar/browser-translate-extension/actions/workflows/ci.yml)

轻译是一个面向 Chrome 和 Edge 的 Manifest V3 双语网页翻译扩展。默认使用哔哩哔哩开源
Index-Translate 的免费公网 API，不需要 API Key，也不需要额外启动本地代理。

## 功能

- 一键翻译当前网页正文，在原文下方插入译文。
- 双语、仅原文、仅译文三种显示模式。
- 长页面分批翻译，显示实时进度，可随时取消和无刷新还原。
- 自动跳过代码块、表单、导航等内容，并保护 URL、内联代码和常见占位符。
- 本地缓存相同文本的译文，默认保留 7 天。
- 右键翻译选中文本，以及弹窗内快速翻译一段文字。
- 支持切换到本地部署或自定义 OpenAI Chat Completions 兼容接口。
- 设置页可检查当前仓库的 GitHub Release，发现新版本后引导下载 ZIP 并重新加载扩展。

## 安装

1. 打开 `chrome://extensions` 或 `edge://extensions`。
2. 开启“开发者模式”。
3. 点击“加载已解压的扩展程序”。
4. 选择本仓库根目录。
5. 打开任意普通网页，点击工具栏中的“轻译”，再点击“翻译当前页面”。

执行 `npm run package` 会按 `manifest.json` 中的版本生成
`dist/lite-translate-<version>.zip`，解压后也可按上述方式加载。

## 翻译服务与隐私

默认请求 `https://index-translate.bilibili.com/v1/chat/completions`，模型为
`Index-Translate-35B-A3B`。网页正文会发送到该公网服务。它没有公开 SLA、稳定配额或长期可用
承诺，因此设置页会明确标记为“实验性”。

扩展使用仅限 Index 域名、仅限本扩展发起请求的 `declarativeNetRequest` 规则移除 `Origin`，
避免服务端 WAF 对 `chrome-extension://` 请求返回 412；该规则不会修改普通网页请求。

自定义 Provider 的 API Key 仅保存在 `chrome.storage.local`。扩展不要求账号，也不上传网页快照。

## 开发与验证

```bash
npm test
npm run check
npm run test:e2e:mock
npm run test:e2e
npm run package
```

GitHub Actions 分为三层：`CI` 在提交到 `main`、Pull Request 和手动触发时执行 JavaScript 语法
检查、单元测试、扩展结构校验、打包校验和确定性 Mock Chrome E2E；`Chrome E2E` 每天北京时间
02:30 或手动触发，使用真实 Chrome 验证解压后的发布包、DNR 规则和 Index 公网 API；`Release`
在推送匹配版本的 `v*` 标签时创建 GitHub Release，也可手动执行只构建不发布的演练。工作流
产物默认保留 14 天。`Release PR` 在 `main` 每次更新后维护版本发布 PR，合并后自动更新
`package.json`、`manifest.json` 和 `CHANGELOG.md`，创建版本标签和 GitHub Release，并直接调用
`Release` 重新验证 ZIP、生成 SHA-256 校验和与上传发布资产。手动推送版本标签仍可独立触发相同
发布流程。自动创建或更新发布 PR 时，workflow 会把 `CI` 精确派发到该 PR 分支，以满足主分支
required status checks。发布 job 绑定 `github-release` environment，
因此每次真实 GitHub Release 都会留下可追溯的 Deployment 记录。

发布流程：合并 `Release PR` -> 等待 `CI` -> 自动创建 `v<version>` 标签 -> 自动生成 GitHub Release。
Chrome Web Store 和 Edge Add-ons 尚未接入：它们需要对应开发者账号、扩展条目 ID、签名/上传凭据和
商店素材，接入后应分别使用 `chrome-web-store`、`edge-addons` environment，不用虚构部署记录。

两条 E2E 都会启动隔离的临时 Chrome 配置，通过真实工具栏弹窗完成页面翻译、错误恢复、取消、
缓存、显示模式和还原测试，不会读取或修改日常 Chrome 用户数据。`npm run test:e2e:mock` 使用 CDP
在扩展 Service Worker 的网络边界返回确定性 Index 兼容响应，不访问公网，作为每次提交的 CI 门禁；
`npm run test:e2e` 访问真实 Index 公网 API，作为定时 Canary。两者都依赖 macOS Chrome 和扩展
调试接口。

## 已知限制

- 不支持浏览器内部页面、扩展商店、PDF 查看器等禁止脚本注入的页面。
- 动态复杂 SPA 可能在内容更新后需要重新翻译。
- 本版不包含 PDF、图片 OCR、视频字幕、输入框替换和账号同步。
- Index 免费公网服务不可用时，请在设置中切换到自定义 OpenAI 兼容接口。

## 许可证

MIT
