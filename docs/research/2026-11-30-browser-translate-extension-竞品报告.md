---
title: "浏览器翻译插件竞品与产品研究"
status: draft
created: 2026-11-30
last_reviewed: 2026-11-30
tags: [product-research, browser-extension, translation, index-translate]
---

# 浏览器翻译插件竞品与产品研究

## 1. 执行摘要

本项目不应继续以“弹窗输入文本 + 右键翻译”为核心，因为 Chrome、Edge、Safari 及多款成熟扩展已经覆盖基础整页翻译和选词翻译。更有价值的首版方向是：

> 面向技术资料阅读的无登录轻量双语阅读器，强调原文可核对、术语与代码保护、翻译服务透明、支持本地或自有 API，并尽量不破坏网页交互。

翻译引擎推荐采用哔哩哔哩 IndexTeam 开源的 **Index-Translate**，同时保留 OpenAI 兼容 Provider 抽象。需要明确区分三种使用方式：

1. **正式可依赖**：用户本地部署 Index-Translate 2B/9B，或使用有明确配额与服务条款的自有 API。
2. **适合首轮个人实验**：官方免费公网 `Index-Translate-35B-A3B`。Chrome / Edge 扩展可在自身网络层定向移除 `Origin` 后直接访问；本地桥接代理作为兼容路径。
3. **不应采用**：B 站视频字幕接口、播放器内部接口、依赖 Cookie/WBI/风控绕过的非公开接口。

官方免费端点没有公开 SLA、稳定配额或独立服务条款。2026-11-30 实测：明确绕过系统代理后，普通无 `Origin`、普通网页 `Origin` 和 `Origin: null` 请求均返回 200，只有带 `chrome-extension://...` Origin 的请求返回 412，响应来自服务端 OpenResty/WAF。说明 412 不是代理导致，而是扩展 Origin 触发了服务端规则。Chrome / Edge MV3 可使用 `declarativeNetRequest`，仅针对 Index API 且仅针对扩展自身发起的请求移除 `Origin`，从而把该兼容逻辑封装在插件内部；本地代理不再是必选项。不过免费公网端点仍不能作为有 SLA 保证的唯一后端。

## 2. 场景卡片

| 项目 | 内容 |
| --- | --- |
| 使用者 | 首版假设为经常阅读英文技术文档、GitHub、新闻与长文章的中文用户；具体人群尚未由用户确认 |
| 发生场景 | 在 Chrome / Edge 中阅读外文网页，需要快速理解，同时保留原文用于核对 |
| 当前流程 | 浏览器整页翻译、复制到翻译网站、沉浸式翻译、DeepL 或自定义大模型接口 |
| 核心痛点 | 原文被覆盖；术语、代码与公式误译；复杂页面被破坏；第三方服务和权限不透明；登录、订阅与额度摩擦 |
| 理想结果 | 一键生成稳定的网页双语视图，原文始终可见，可清楚知道文本发往哪个服务，并能使用本地或自有模型 |
| 成功标准 | 普通文章页可翻译、还原和重复访问；代码与常见占位符不被破坏；长页面不中断交互；错误可理解、可恢复 |
| 平台约束 | 首版 Chrome / Edge，Manifest V3；后续再评估 Firefox / Safari |
| 隐私约束 | 不要求账号；不默认上传快照；清楚显示 Provider；密钥仅存浏览器扩展存储；允许 localhost 与自托管 |
| 预算约束 | 首版不自建高成本公共推理服务；免费公网 API 只作为显式实验选项 |
| 明确不需要 | 首版不自研通用翻译模型，不复制沉浸式翻译全部能力，不做账户体系 |
| 本次假设 | 产品优先服务自己和技术用户，而非立即面向大众商店规模化发布 |

## 3. 候选与替代方案

| 方案 | 类型 | 一句话定位 | 与本项目的关系 | 主要证据 |
| --- | --- | --- | --- | --- |
| Chrome / Edge 原生翻译 | 替代方案 | 零安装整页替换与基础选词翻译 | 基础能力不值得重复；缺少稳定双语排版、自定义模型和术语控制 | 浏览器官方帮助与开发者文档 |
| 沉浸式翻译 | 直接竞品 | 多场景双语网页、PDF、字幕与输入框翻译 | 产品交互标杆；当前仓库明确不是开源软件，不能复制代码 | 官方产品页、商店、GitHub 发布仓库 |
| DeepL 浏览器扩展 | 直接竞品 | 高质量选词、输入框与付费整页翻译 | 术语与输入框体验标杆；服务封闭、整页双语并非核心 | DeepL 官方支持中心 |
| Trancy | 局部竞品 | 双语字幕、网页翻译与语言学习 | 学习工作流标杆；首版不应扩张到收藏、口语和训练体系 | 产品页、少数派与商店评论 |
| FluentRead | 开源竞品 | 多 Provider 双语网页与文档翻译 | 功能与测试体系可借鉴；GPL-3.0，不并入 MIT 代码 | GitHub 仓库与许可证 |
| Index-Translate 官方扩展 | 开源参考 | 配合本地部署模型的原生 JS 双语网页扩展 | 最相关的引擎与网页翻译实现；Apache-2.0，可在保留声明后复用 | bilibili/Index-Translate 官方仓库 |
| huayi-translator | 开源参考 | MV3 划词翻译与 OpenAI 兼容 Provider | 最小权限、Provider 分层和测试基线参考；Apache-2.0 | GitHub 仓库与许可证 |
| Firefox 本地翻译 | 机制标杆 | 模型下载到本地，内容不离开设备 | 隐私承诺标杆；证明“本地翻译”不是差异化终点，仍需双语交互与跨浏览器能力 | Mozilla 官方文档 |

## 4. 重点方案拆解

### 4.1 沉浸式翻译

- 目标场景：网页、PDF、EPUB、字幕、输入框和图片等多载体翻译。
- 核心价值：保留原文的双语排版，以及大量站点规则和翻译服务适配。
- 用户反馈中的优势：双语阅读、PDF 与字幕覆盖、引擎可切换。
- 用户反馈中的摩擦：免费额度与登录变化、复杂网页布局、性能、隐私信任和权限范围。
- 复用限制：当前 GitHub 仓库只发布构建产物，英文 README 明确声明不是开源软件；只能研究可观察交互，不能复制代码。

### 4.2 DeepL

- 目标场景：高质量局部翻译、输入框替换、整页翻译、PDF 与 SRT 文件翻译。
- 核心路径：选词后在浮层或侧栏显示译文，可复制、朗读、替换输入框文本；Pro 提供整页翻译。
- 可借鉴机制：输入框可撤销替换、术语表、正式/非正式语气、明确的数据处理说明。
- 与本项目的差异：本项目应更强调自定义后端、本地部署、无账号核心功能和网页双语对照。

### 4.3 Index-Translate

- 官方项目：`bilibili/Index-Translate`，根项目与 `extension/` 均为 Apache-2.0。
- 能力：150 种语言文本翻译，支持术语、结构、占位符、社交元素、版式和语体约束；另有图片、语音、音节控制和长文模型。
- 公网 API：OpenAI 兼容，Base URL 为 `https://index-translate.bilibili.com/v1`，公开模型包括 `Index-Translate-35B-A3B`。
- 浏览器限制：扩展 Origin 会触发服务端 WAF 412。Chrome / Edge 可用定向 DNR 规则在扩展内部移除 `Origin`；本地桥接代理是另一条兼容路径。请求体仍需设置 `enable_thinking=false` 与 `temperature=0.0`。
- 官方网页扩展：Chrome / Edge / Firefox MV3，支持双语、替换原文、划词、批处理、并发、缓存、格式保护和还原页面。
- 风险：免费公网服务未公布 SLA、永久承诺、配额和数据处理细则；不适合作为公开产品唯一后端。

### 4.4 浏览器原生翻译

- Chrome、Edge、Safari 已提供整页翻译与局部翻译；Firefox 强调完全本地处理。
- 原生能力的优势是零门槛、无额外扩展和基础语言规则。
- 仍未被稳定覆盖的缺口：整页双语对照、自定义 Provider / Prompt / 术语表、跨浏览器一致交互、可见的数据流向和本地/云端切换。

## 5. 能力矩阵

| 能力 | 浏览器原生 | 沉浸式翻译 | DeepL | Index 官方扩展 | 本项目建议 | 痛点价值 |
| --- | --- | --- | --- | --- | --- | --- |
| 整页替换翻译 | 原生 | 支持 | Pro 支持 | 支持 | 非核心 | 低 |
| 网页双语对照 | 未确认 | 支持 | 局部原文/译文；整页以切换为主 | 支持 | MVP | 高 |
| 一键还原页面 | 原生可恢复 | 支持 | 支持显示原文 | 支持 | MVP | 高 |
| 划词翻译 | 多浏览器支持 | 支持 | 支持 | 支持 | MVP 次要能力 | 中 |
| 自定义 OpenAI 兼容后端 | 不支持 | 支持 | 不支持 | 支持 | MVP | 高 |
| Index-Translate 本地部署 | 不支持 | 可自定义接入 | 不支持 | 原生目标 | MVP | 高 |
| 免费公网 Index API | 不支持 | 需兼容处理 | 不支持 | 可在扩展网络层移除 Origin | 实验选项，可全封装直连 | 中 |
| 术语表与格式保护 | 基础能力有限 | 支持程度依配置 | 支持术语表 | 模型与 Prompt 支持 | MVP 轻量版 | 高 |
| Provider 与数据流提示 | 浏览器品牌可见 | 用户争议较多 | 官方说明较完整 | 设置可见 | MVP 强制显示 | 高 |
| 本地缓存 | 浏览器内部未知 | 支持 | 未确认 | 支持 7 天缓存 | MVP | 中 |
| PDF | Edge / DeepL 等部分支持 | 支持 | 支持 | 不支持 | 暂缓 | 中高 |
| 视频双语字幕 | Chrome / Trancy 等部分支持 | 支持 | 文件级 SRT | 不支持 | 暂缓 | 中高 |
| 无登录核心功能 | 原生 | 当前策略依功能而异 | 基础可用，部分能力付费 | 支持 | MVP | 高 |

## 6. 原草案差距与最终实现

开发开始前的 0.1.0 草案只适合作为概念验证，当时的差距如下：

- 原草案已有：MV3、设置页、弹窗文本翻译、右键选中文本翻译、OpenAI Chat Completions 请求。
- 原草案缺少：当前网页正文提取、双语译文插入、页面还原、批处理、缓存、取消、进度、格式占位符保护和自动测试。
- 原草案默认请求 `api.openai.com` 且强制要求 API Key，与 Index 免费公网和本地部署模式不匹配。
- 原草案静态注入 `<all_urls>` 且请求全网固定主机权限，隐私与最小权限设计不足。
- 原草案没有 `chat_template_kwargs.enable_thinking=false`，也没有针对已观察到的 Index JSON 格式漂移进行严格解析。

最终 1.0.0 已完成核心流程重建：默认 Index 直连、按需注入、串行小批次、缓存、取消、进度、三种模式、还原、URL/内联代码/常见占位符保护、自定义 Provider 和真实 Chrome E2E。缓存读写失败不会丢弃已取得译文；模型删除或复制占位符时，该段不会插入残缺译文。当前未实现自动重试或并发请求，文档不以此作为已交付能力。

## 7. 建议 MVP

### 7.1 核心闭环

1. 用户在任意普通文章页点击扩展，选择“翻译当前页面”。
2. 插件只提取可见正文块，跳过代码、表单、导航、按钮和不可见内容。
3. 内容按批次发送到当前明确显示的 Provider。
4. 译文插在原文下方，用户可查看进度、取消、切换双语/仅译文并一键还原。
5. 相同文本、语言和模型命中本地缓存，不重复请求。

### 7.2 Provider 设计

| Provider | 默认地位 | 接口 | 适用场景 | 关键提示 |
| --- | --- | --- | --- | --- |
| Index 免费公网直连 | 首版实验默认 | `https://index-translate.bilibili.com/v1` | Chrome / Edge 扩展内部定向移除 `Origin` 后访问官方 35B | UI 明确显示“实验性公网服务，无 SLA”；规则只影响扩展自身请求 |
| Index 本地桥接 | 兼容选项 | `http://127.0.0.1:8080/v1` | 不使用 DNR 或其他客户端无法直连时 | UI 明确显示“实验性公网服务，经本地代理转发” |
| Index 本地部署 | 正式推荐 | vLLM / SGLang OpenAI 兼容地址 | 隐私、稳定性和离线需求 | 无 API Key；显示“内容不离开指定服务器” |
| 自定义 OpenAI 兼容接口 | 保留 | 用户填写 Base URL、模型和 Key | 商业 API、自建代理、其他模型 | 不预设服务承诺；密钥仅本地保存 |
| B 站字幕/内部接口 | 排除 | 不实现 | 不适用于任意文本翻译 | 不提供 Cookie、WBI 或风控绕过配置 |

### 7.3 MVP 能力与验收

| 能力 | 机制 | 异常流程 | 验收标准 |
| --- | --- | --- | --- |
| 当前页双语翻译 | 提取块级正文，原文下插译文 | 单批失败显示明确错误；整页可取消 | 受控文章 fixture 在真实 Chrome 中完成翻译、取消和还原；外站页面留作后续回归集 |
| 格式与代码保护 | 代码、URL、内联代码和常见占位符预处理后恢复 | 占位符缺失或重复时保留原文并标记该段失败 | 代码块不参与翻译；内联代码、链接、`{name}`、`{0}`、`%s`、`{{…}}`、`${…}` 不被改写 |
| 批处理与进度 | 串行小批次、实时计数 | 429/412/5xx 给出具体提示，不自动重试 | 长页面可见进度，页面仍可滚动和点击；取消后 DOM 不再增长 |
| Provider 透明 | 弹窗显示当前服务、地址类型与是否云端 | 未配置或服务不可用时引导设置 | 用户在请求前能知道文本将发往 localhost、自建地址或公网服务 |
| 缓存 | Provider + 地址 + 模型 + 目标语言 + Prompt + 文本哈希，带容量与有效期 | 读写缓存失败不丢失译文；写入和清理串行化 | 重复翻译不产生第二次请求，可手动清理缓存 |
| 页面还原 | 记录插入节点与替换状态 | 页面 DOM 变化时只移除插件节点 | 无需刷新即可恢复原页面 |
| 无登录使用 | 设置保存在扩展本地 | 不提供云同步 | 核心翻译能力不依赖账号 |

### 7.4 权限建议

- 使用 `activeTab` + `scripting`，由用户点击后注入，而不是默认静态注入所有网页。
- Provider 主机权限使用 `optional_host_permissions` 按需申请。
- 免费公网 Provider 启用时，使用限定到 `index-translate.bilibili.com`、扩展自身 initiator 和 `xmlhttprequest` 的 `declarativeNetRequest` 规则移除 `Origin`；不能影响普通网页或其他扩展请求。
- 不请求 `tabs`、`cookies`、`webRequestBlocking` 等首版不需要的权限。

### 7.5 暂不实现

| 能力 | 暂缓原因 | 重新评估条件 |
| --- | --- | --- |
| PDF 保真翻译 | 浏览器 PDF 查看器不能按普通 DOM 注入；需要独立阅读器和视觉回归 | 网页 MVP 稳定后，有明确 PDF 样本和验收集 |
| 视频双语字幕 | 站点适配、时序、字幕源与 UI 冲突复杂 | 用户明确把视频学习作为核心场景 |
| 图片 OCR / 多模态 | 权限、上传与成本边界尚未确定 | Index 图片 API 的数据处理和稳定性明确 |
| 输入框自动替换 | 误写风险高，需要撤销和编辑器适配 | 双语阅读流程验证后 |
| 账户与云同步 | 增加后端、合规和维护成本 | 本地产品出现跨设备同步刚需 |
| Firefox / Safari | 权限与发布链路不同 | Chrome / Edge MVP 通过真实页面验收 |
| 公共托管代理 | 需要成本、限流、防滥用、隐私政策与服务条款 | 决定面向大众发布并愿意承担后端运营 |

## 8. 技术路线与开源复用

| 项目 | 许可证 | 可复用部分 | 结论 |
| --- | --- | --- | --- |
| bilibili/Index-Translate `extension/` | Apache-2.0 | DOM 提取、双语/替换模式、批处理、缓存、模型请求与测试思路 | 最重要参考；复制时保留许可证、版权和修改声明 |
| Rayyy950/huayi-translator | Apache-2.0 | MV3 最小权限、Provider 分层、API Key 存储、单测与 E2E | 可复用工程结构；需独立核验生产成熟度 |
| GoogleChrome/chrome-extensions-samples | Apache-2.0 | MV3 API、side panel、权限和云 AI 请求基线 | 可直接参考官方模式 |
| old-immersive-translate | MPL-2.0 | 文本节点处理与缓存思路 | 主要借鉴；修改过的 MPL 文件需保持 MPL |
| FluentRead | GPL-3.0 | Provider 注册、站点规则与测试设计 | 只研究，不复制代码到 MIT 项目 |
| NextAI Translator | AGPL-3.0 | 多供应商配置与划词交互 | 只研究，不复制代码到 MIT 项目 |
| immersive-translate 当前仓库 | 非开源声明 | 可观察交互与产品范围 | 不复制构建产物或代码 |
| crx-selection-translate | 无 LICENSE | 无可安全复用源码 | 排除 |

如果实际复制 Apache-2.0 文件，应增加第三方声明，并在修改文件中清楚标记变更。当前项目的 MIT LICENSE 不能替代上游文件的 Apache-2.0 条件。

## 9. 风险与待验证假设

| 假设或风险 | 当前证据 | 验证方式 | 影响 |
| --- | --- | --- | --- |
| Chrome / Edge 商店允许该定向 DNR 规则 | Chrome 官方 API 支持修改请求头，官方 Index 扩展也采用同类机制；尚未经过商店审核 | 使用最小权限和单一域名规则打包，执行本地真实扩展测试并核对商店政策 | 决定免费公网直连能否作为发布版实验 Provider |
| 免费公网 API 可长期使用 | 官方称免费，但无 SLA、配额和长期承诺 | 仅做轻量可用性测试；保留可切换 Provider | 不能成为唯一后端 |
| Index 模型适合段落批处理 | 官方扩展已实现 JSON 数组批处理；本项目真实 API E2E 已通过 | 后续用更多真实页面统计格式错误率 | 决定是否加入有限重试和批大小自适应 |
| 双语插入不会破坏页面 | 社区反馈复杂页面存在布局与交互问题 | 建立 GitHub、Wikipedia、MDN、新闻、论坛等回归页面集 | 核心质量风险 |
| `activeTab` 足够完成核心体验 | 官方 MV3 支持用户操作后的临时权限 | 在 SPA、iframe 和延迟加载页面验证 | 决定是否需要可选站点权限 |
| 用户更在意阅读而非语言学习 | 社区证据显示两条工作流不同 | 由用户确认首版目标 | 决定是否加入收藏、单词与字幕 |

## 10. 当前推荐决策

最终采用的 1.0.0 基线：

- 产品：Chrome / Edge 的轻量双语网页阅读器。
- 用户：自己与技术用户优先，无账号。
- 引擎：Index-Translate 为主，Provider 接口保持通用。
- 默认接入：Chrome / Edge 内部定向移除扩展 Origin 后直连免费公网端点，并标为实验性；本地桥接代理作为兼容选项。
- 核心功能：当前页双语翻译、还原、进度/取消、缓存、术语与代码保护、Provider 透明。
- 延后：PDF、字幕、图片、输入框替换、账户体系和跨浏览器。
- 代码状态：核心流程已重建并完成真实 Chrome 验收；未复制受限制竞品源码。

## 11. 来源

### 一手来源

- [bilibili/Index-Translate](https://github.com/bilibili/Index-Translate)，官方模型、API、扩展、Apache-2.0，访问于 2026-11-30。
- [Index-Translate 中文 README](https://github.com/bilibili/Index-Translate/blob/main/README_zh.md)，免费 API、模型能力与更新记录。
- [Index-Translate 沉浸式翻译配置](https://github.com/bilibili/Index-Translate/blob/main/docs/immersive_translate_zh.md)，CORS、WAF、本地代理与思考抑制。
- [Index-Translate 官方扩展](https://github.com/bilibili/Index-Translate/tree/main/extension)，网页双语翻译实现与测试。
- [Chrome 网页翻译](https://support.google.com/chrome/answer/173424?hl=zh-Hans)，官方帮助。
- [Chrome Translator API](https://developer.chrome.com/docs/modern-web-guidance/guides/built-in-ai/translator?hl=zh-cn)，本地翻译 API。
- [Edge 网页翻译](https://www.microsoft.com/zh-cn/edge/features/translate?form=MA13KW)，官方产品页。
- [Firefox 翻译](https://www.mozilla.org/zh-CN/firefox/features/translate/)，本地翻译与隐私声明。
- [Safari 网页翻译](https://support.apple.com/zh-cn/guide/safari/ibrw646b2ca2)，官方帮助。
- [Safari 翻译隐私](https://support.apple.com/zh-cn/guide/safari/ibrw6ea421e3)，官方数据处理说明。
- [DeepL 浏览器扩展](https://support.deepl.com/hc/en-us/articles/4407580229522-Translate-with-the-browser-extensions)，官方能力说明。
- [DeepL 数据保护](https://support.deepl.com/hc/en-us/articles/26380849099932-DeepL-infrastructure-and-data-protection)，官方隐私与基础设施说明。
- [Chrome Manifest V3](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3?hl=zh-cn)，MV3 约束。
- [GoogleChrome/chrome-extensions-samples](https://github.com/GoogleChrome/chrome-extensions-samples)，Apache-2.0 官方样例。
- [Rayyy950/huayi-translator](https://github.com/Rayyy950/huayi-translator)，Apache-2.0 MV3 划词翻译实现。
- [FluentRead/FluentRead](https://github.com/FluentRead/FluentRead)，GPL-3.0 多 Provider 翻译扩展。
- [nextai-translator/nextai-translator](https://github.com/nextai-translator/nextai-translator)，AGPL-3.0 多平台翻译工具。
- [immersive-translate/immersive-translate](https://github.com/immersive-translate/immersive-translate)，当前发布仓库及非开源声明。

### 社区与二手观察

- [少数派：沉浸式翻译相关介绍](https://sspai.com/post/83943)，双语阅读、PDF 与多场景使用观察。
- [少数派：Trancy 相关介绍](https://sspai.com/post/95088)，字幕与语言学习工作流。
- [V2EX：沉浸式翻译讨论](http://v2ex.com/t/941217)，性能、交互和实际使用反馈。
- [V2EX：浏览器翻译问题讨论](http://v2ex.com/t/830150)，语言识别、代码和术语误译。
- [V2EX：隐私与服务争议讨论](https://v2ex.com/t/1151203)，只作为社区观察，不作为已证实事故。
- [Firefox Add-ons 评论](https://addons.mozilla.org/en-US/android/addon/immersive-translate/reviews/2232657)，单个用户的性能与交互反馈。

### 本次实测

- 2026-11-30 对 `https://index-translate.bilibili.com/v1/chat/completions` 发送无敏感文本最小请求：无 `Origin` 返回 200 和译文。
- 明确使用 `--noproxy '*'` 绕过系统代理后，同一端点带 `Origin: chrome-extension://...` 返回 412，响应服务器为 OpenResty；普通网页 Origin、`Origin: null` 和无 Origin 均返回 200。因此 412 与是否使用代理无关，触发条件是扩展 Origin。
- Chrome 官方 `declarativeNetRequest` 支持 `modifyHeaders`；实现时可将规则收窄到 Index API 域名、扩展自身 initiator 和 XHR。官方 Index 扩展文档也说明其网络层会自动移除 Origin。
- 未进行压力测试、账号测试、字幕接口调用或风控绕过。

## 12. 研究限制

- 本轮未对所有社区关键词执行正式的二阶跨平台搜索；关于产品口碑的判断以趋势和机会假设呈现，不作为用户比例统计。
- 部分商店评论来自聚合站，采样与去重方法不透明，只作为线索。
- 当前价格、免费额度、语言清单和浏览器实验 API 版本变化较快，实施前需再次核验。
- 本报告不是法律意见；许可证与公开 API 使用条件在正式发布前应再做人工复核。
- HTML 已完成结构检查；成品已在隔离 Chrome 158 中完成真实工具栏、Index 直连、页面翻译、缓存、模式、取消和还原端到端验证，但未单独进行调研报告的移动端截图式视觉验证。
