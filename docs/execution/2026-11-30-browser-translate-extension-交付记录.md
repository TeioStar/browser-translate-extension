---
title: "交付记录：轻译 1.0.0"
status: complete
created: 2026-11-30
implementation_plan: "../plans/2026-11-30-browser-translate-extension-实施计划.md"
execution_record: "2026-11-30-browser-translate-extension-执行记录.md"
baseline_commit: ""
final_commit: ""
---

# 交付记录：轻译 1.0.0

## 1. 交付摘要

- 分支 / 工作树：`main`，仓库尚无提交，保留现有 staged / unstaged / untracked 状态。
- 完成里程碑：Index 直连与 Provider、网页双语闭环、设置/缓存/局部翻译、真实浏览器验收和发布包。
- 未完成任务：无阻塞项。
- 设计基线：符合批准的 Chrome / Edge MV3 无登录双语网页翻译 MVP。

## 2. 用户可见变化

- 默认零配置使用哔哩哔哩 Index-Translate 免费公网 API，无需本地代理。
- 当前页正文下插入译文，支持双语、仅原文、仅译文、进度、取消和无刷新还原。
- 跳过代码块、导航和表单，保护 URL、内联代码与常见模板占位符。
- 支持本地缓存、清缓存、弹窗单段翻译、右键选词翻译和自定义 OpenAI 兼容接口。

## 3. 整体功能验证

| 验证 | 方法 | 结果 |
| --- | --- | --- |
| 协议与并发边界 | `npm test` | 10/10 PASS |
| Manifest / 文件 | `npm run check` | PASS |
| 真实扩展流程 | `npm run test:e2e` | Chrome 158 隔离 profile，26 项 PASS |
| 源码语法 | 全部 JS/MJS `node --check` | PASS |
| Diff 卫生 | `git diff --check` | PASS |
| 发布包 | `unzip -t`、源码逐文件比较、解压目录 E2E | PASS |

## 4. 评审

- 独立代理初评：修订后可交付。
- 已修复全部阻塞、高风险和确认成立的中风险问题。
- 修复后目标复核：未发现新的阻塞或高风险，最终结论为“可交付”。
- 原生右键菜单点击未自动化、Edge 未单独自动化，均经评审确认不阻塞并作为已知验证边界披露。

## 5. 计划偏差

- 实现使用串行小批次，不宣称有限并发或自动重试；文档已按实际行为修正。
- E2E 使用受控本地文章 fixture 和真实 Index 网络请求，而非自动访问 Wikipedia / GitHub / 技术博客，避免外站结构波动；浏览器真实入口和网络链路已覆盖。

## 6. 数据、配置与回滚

- API Key 仅保存在 `chrome.storage.local`。
- 固定主机权限仅含 Index；自定义接口按 origin 动态申请权限。
- 回滚：在扩展管理页移除扩展，或加载先前版本目录；无服务端迁移。

## 7. 已知限制

- Index 免费公网 API 无 SLA、稳定配额或长期可用承诺。
- 复杂动态 SPA 更新后可能需要重新翻译。
- 不支持浏览器内部页、扩展商店、PDF 查看器、图片 OCR、视频字幕和输入框替换。
- 自定义 Provider 的表单值暂未按 Provider 分组保存，切换到 Index 会覆盖当前表单中的自定义值。

## 8. 发布包

- 文件：`dist/lite-translate-1.0.0.zip`
- SHA-256：`bd631ea6321534f3d9ed5d4167a28e0a1f70a484a6dd1688036aec3735caae77`。
- Git：未提交、未推送。
