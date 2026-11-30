---
title: "交付记录：PR 确定性浏览器 E2E"
status: complete
created: 2026-11-30
implementation_plan: "../plans/2026-11-30-browser-translate-extension-实施计划.md"
baseline_commit: "ebdfdf5fc7c385fef4ea7a926505ac2b937f918e"
final_commit: "工作树待提交"
---

# 交付记录：PR 确定性浏览器 E2E

## 交付摘要

- 在现有真实 Index Canary 之外增加确定性的 Mock Chrome E2E，并作为 `CI` 的独立 macOS job。
- Mock 在扩展 Service Worker 的 CDP 网络边界返回 OpenAI 兼容响应，不修改生产扩展代码、Manifest 权限或 Provider 配置。
- 同一套浏览器流程覆盖发布包加载、DNR、快速翻译、整页翻译、错误恢复、缓存、显示模式、取消和还原。

## 验证结果

| 验证 | 方法 | 结果 |
| --- | --- | --- |
| Mock 响应协议 | `npm test` | 13/13 PASS |
| 扩展结构 | `npm run check` | PASS |
| 源码语法 | `node --check` | PASS |
| 源码目录浏览器流程 | `npm run test:e2e:mock` | PASS，30 项断言 |
| ZIP 发布包浏览器流程 | `EXTENSION_PATH=dist/mock-e2e-gate-v3 npm run test:e2e:mock` | PASS，30 项断言 |
| ZIP 完整性 | `unzip -t dist/lite-translate-1.0.0.zip` | PASS |
| 真实 Index Canary | `npm run test:e2e` | 快速翻译成功；整页请求因上游 HTTP 504 失败 |

## 设计与限制

- PR 门禁不访问 Index 公网，结果不受上游限流、超时和服务状态影响。
- Mock 模式关闭公网 DNS，并在 Service Worker 层拦截全部 HTTP(S)；非预期请求直接失败，Index 请求必须符合模型、采样和思考模式契约。
- 定时 `Chrome E2E` 继续访问真实 Index，用于发现公网 API、DNR 或浏览器环境漂移。
- 独立走查初次判定无阻塞、无高风险、可交付；提出的公网 fail-closed、CDP 事件收敛和请求契约三项中风险均已修复并复验。
- 第二轮独立走查发现 Service Worker `Runtime` 域未启用；修复后后台未捕获异常和 `console.error` 也会阻塞门禁，源码与 ZIP 均已复验。
- 本轮没有启用 `main` 分支保护；在仓库设置中将 `CI / Mock Chrome 门禁` 设为必需检查后，门禁才具备强制性。
- 回滚时可移除 `CI` 中的 `browser-e2e` job、`test:e2e:mock` 命令和 Mock 模块；生产扩展无需迁移。
