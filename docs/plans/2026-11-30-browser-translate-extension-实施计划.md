---
title: "轻译 MVP 实施计划"
status: approved
created: 2026-11-30
approved: 2026-11-30
product_plan: "2026-11-30-browser-translate-extension-产品计划.md"
---

# 轻译 MVP 实施计划

## 架构决定

- ADR-01：Manifest V3；弹窗触发后用 `activeTab + scripting` 注入页面脚本，不常驻读取所有网页。
- ADR-02：Index 请求由 Service Worker 发起，DNR 只对 Index 域名、本扩展 initiator、XHR 删除 `Origin`。
- ADR-03：页面脚本负责正文提取、DOM 插入和任务状态；后台负责 Provider、缓存、批请求和取消。
- ADR-04：翻译采用小批量严格 JSON 协议，原文 DOM 不改写，译文作为相邻节点插入。

## 消息契约

| 消息 | 方向 | 用途 |
| --- | --- | --- |
| `START_PAGE_TRANSLATION` | Popup → Content | 提取并翻译当前页 |
| `GET_PAGE_STATE` | Popup → Content | 读取进度和当前模式 |
| `CANCEL_PAGE_TRANSLATION` | Popup → Content → Background | 取消任务和网络请求 |
| `RESTORE_PAGE` | Popup → Content | 移除插件插入内容并恢复原文 |
| `SET_DISPLAY_MODE` | Popup → Content | 双语、仅原文、仅译文 |
| `TRANSLATE_BATCH` | Content → Background | 翻译一个段落批次 |
| `TRANSLATE_TEXT` | Popup/Context → Background | 翻译单段文本 |

## 实施任务

- T-001：更新 Manifest 权限、DNR 动态规则和按需脚本注入。
- T-002：实现 Index / 自定义 Provider、严格 JSON 解析、缓存、取消和错误映射。
- T-003：实现正文块提取、占位符保护、批处理、进度、译文插入和还原。
- T-004：重做弹窗和设置页，提供服务透明、页面控制和连接测试。
- T-005：补充 Node 自动测试、Manifest 校验、发布打包脚本和 README。
- T-006：在隔离 Chrome 配置中加载扩展，验证 Index 请求、页面翻译、取消、还原和错误状态。

## 验收命令

```bash
npm test
npm run check
npm run test:e2e
npm run package
```

最终发布包为 `dist/lite-translate-1.0.0.zip`。当前已在真实 Google Chrome 158 的隔离配置中完成自动化验收；Edge 作为兼容目标保留，但本轮未单独自动化。
