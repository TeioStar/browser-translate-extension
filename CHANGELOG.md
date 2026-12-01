# 更新日志

## [1.0.1](https://github.com/TeioStar/browser-translate-extension/compare/v1.0.0...v1.0.1) - 2026-12-01

### 修复

- 页面翻译批次最多并发执行 3 批，减少长页面串行等待时间。
- 修复取消翻译时并发批次之间的竞态问题。
- 增加并发翻译与批量缓存写入回归测试。
