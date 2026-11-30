---
title: "轻译 MVP 产品计划"
status: approved
created: 2026-11-30
approved: 2026-11-30
approval_basis: "用户要求直接开发测试一个成品，并确认插件内封装 Index 免费 API"
research: "../research/2026-11-30-browser-translate-extension-竞品报告.md"
---

# 轻译 MVP 产品计划

## 产品目标

交付一个可直接加载到 Chrome / Edge 的无登录双语网页翻译扩展。用户点击扩展后即可使用
Index-Translate 免费公网 API 翻译当前页面，无需启动本地代理；同时保留自定义 OpenAI 兼容接口。

## MVP 范围

| 模块 | 标识 | 用户可见结果 | 验收 |
| --- | --- | --- | --- |
| 网页翻译 | MOD-01 | 当前页正文下方插入简体中文译文 | 技术文章、GitHub README、普通新闻页可翻译、取消和还原 |
| 翻译服务 | MOD-02 | 默认使用 Index 免费 API，也可切换自定义接口 | Index 通过插件内部 DNR 直连；自定义接口支持 Key |
| 状态与缓存 | MOD-03 | 显示段落进度，重复文本不重复请求 | 可取消进行中的任务；缓存可清理 |
| 局部翻译 | MOD-04 | 右键翻译选中文本 | 页面浮层展示结果或明确错误 |
| 设置与隐私 | MOD-05 | 清楚显示 Provider 和数据去向 | 无账号；Key 仅保存于扩展本地存储 |

## 明确不做

- PDF、图片 OCR、视频字幕、输入框替换。
- 账号体系、云同步、公共自建代理。
- Firefox / Safari 发布适配。
- 对 Index 免费公网 API 的 SLA 或长期可用性承诺。

## 里程碑

1. M-01：完成 Index 直连、Provider 配置、缓存与请求错误处理。
2. M-02：完成网页正文提取、双语插入、进度、取消、模式切换和还原。
3. M-03：完成真实浏览器安装、Index API、页面交互和发布包验证。

## 风险

- Index 免费 API 无 SLA，必须保留自定义 Provider 和明确提示。
- 复杂 SPA 的 DOM 可能动态变化，本轮保证插件节点可安全移除，不承诺所有站点完美排版。
- DNR 规则必须限定为 Index 域名和扩展自身请求，不能影响普通网页流量。
