---
title: "执行记录：轻译 MVP"
status: complete
created: 2026-11-30
implementation_plan: "../plans/2026-11-30-browser-translate-extension-实施计划.md"
branch: main
baseline_commit: "无提交；现有 0.1.0 草案"
---

# 执行记录：轻译 MVP

## 执行环境

- 仓库：`/Applications/myProjects/browser-translate-extension`
- 分支与基线：`main`，仓库尚无提交；现有草案文件来源明确。
- 执行模式：主代理持续开发，最终使用独立代理走查。
- 基线检查：`npm run check` 通过；Index 批量 JSON 请求实测通过。

## 执行批次

| 批次 | 用户可见结果 | 状态 |
| --- | --- | --- |
| B-01 | Index 直连、Provider、缓存和取消 | completed |
| B-02 | 整页双语、进度、模式和还原 | completed |
| B-03 | 设置、自动测试、真实浏览器和发布包 | completed |

## 重要实现决定

- RULING-01：用户“直接开发测试一个成品”批准调研报告推荐的 MVP 范围。
- RULING-02：免费 API 直连是实验 Provider；不承诺 SLA，保留自定义接口。
- RULING-03：页面原文不替换，译文用独立节点插入，降低破坏站点的风险。

## 批次记录

### B-01 Index Provider

- 完成：DNR 定向移除 Origin、Index / 自定义 Provider、严格 JSON 批处理、缓存、取消和错误映射。
- 快速检查：Node 语法检查与 Manifest 校验通过。

### B-02 网页双语

- 完成：按需注入、正文块提取、代码和 URL 保护、批量翻译、页面进度、取消、三种模式和还原。
- 快速检查：内容脚本与弹窗脚本语法检查通过。

### B-03 设置与验证

- 已完成：设置页、连接测试、缓存清理、10 个协议/并发回归测试、真实 Chrome E2E、独立最终走查和发布 ZIP。

## 最终验证证据

- `npm test`：10/10 通过，包含立即取消不发请求与清缓存不被在途请求回写。
- `npm run check`：Manifest V3 与 9 个核心文件校验通过。
- `npm run test:e2e`：真实 Google Chrome 158、隔离临时 profile，26 项 PASS；覆盖扩展加载、DNR、Index 真实请求、内联代码/URL/常见占位符保护、重复段落、列表/表格合法结构、重新翻译失败清理旧译文与恢复、三种显示模式、缓存、无重复节点、还原、取消后稳定性、设置页和控制台错误。
- 沙箱内直接启动 Chrome 会因 Crashpad 权限失败；经批准在沙箱外运行项目自带 E2E 脚本成功，临时 profile 在结束时删除。
- 原生右键菜单点击未通过 CDP 自动化；菜单创建、注入、请求和浮层链路已代码走查，相同翻译请求和浮层基础能力由其他入口间接覆盖。此项经独立评审判定不阻塞。
- Edge 未单独自动化；Manifest V3 API 与 Chrome/Edge 兼容，已如实记录，经独立评审判定不阻塞。

## 412 直连复核

2026-11-30 使用 `curl --noproxy '*'` 明确绕过代理，对同一 Index 端点执行四种请求：

| 请求 Origin | HTTP | 服务端 |
| --- | --- | --- |
| 无 Origin | 200 | uvicorn |
| `https://example.com` | 200 | uvicorn |
| `null` | 200 | uvicorn |
| `chrome-extension://abcdefghijklmnopabcdefghijklmnop` | 412 | openresty |

结论：412 由扩展 Origin 触发服务端 WAF，不是系统代理导致。扩展通过限定 Index 域名、本扩展 initiator 和 XHR 的 DNR 规则在内部移除 Origin，无需本地代理。

## 独立评审与修复

- 评审代理：Codex 独立最终交付评审代理，GPT-5 模型族，具体部署变体未知。
- 初次结论：修订后可交付。
- 已修复：发布包旧版本、内联代码和常见占位符保护、占位符完整性拒绝、列表/表格合法插入、取消后的 DOM 稳定性、请求登记前立即取消、重复正文漏译、240 段静默截断、缓存并发覆盖、缓存失败影响译文、Prompt 未进入缓存键、清缓存与在途回写竞态、重新翻译失败残留旧语言、目标语言 `lang`、自定义接口协议/localhost 判断、DNR 失败阻塞右键菜单创建。
- 修复后目标复核：三项末轮中风险均关闭，未发现新的阻塞或高风险，最终结论为“可交付”。
- 建议项“分别保存两套 Provider 表单值”不影响核心能力，留作后续体验优化。

## 工作树与发布

- 仓库仍无提交；未执行 Git 提交或推送。
- 发布包：`dist/lite-translate-1.0.0.zip`。
- 最终 SHA-256：`bd631ea6321534f3d9ed5d4167a28e0a1f70a484a6dd1688036aec3735caae77`。
