# Product Mode 2.7.0 · 2026-12-31 本机发行（准备）

D-024：用户授权本机升版工作台至 2.7.0 并准备正式发布；对外发布、提交与推送另行授权。工作台 2.7.0 综合构建 `32a92d555e6a5b01a9690c59591c16ff8bbf66900774d32ba265992b3d25a6e4`（194444 字节），独立预设 1.0.0；发行清单 12 文件与 V2.5/V2.6 发行一致。

## 主要变更

- `dashboard/package.json` 2.5.0 → 2.7.0；`dashboard/client.js` 由 2.5.0 构建 `b0fa8be4…`（160755 字节）换为综合构建 `32a92d55…`（含质量、迁移、阶段/审批/中断/反馈/调度只读面板）。
- `V2.md` 标题与 2.6/2.7 说明更新；`README.md` 版本与构建说明更新。
- `build.mjs` 默认入口改为写出已安装的综合构建（原默认写出 2.4.0 构建，可能覆盖现用客户端）。
- `release-check.mjs` pins（dashboard/package.json、dashboard/client.js、V2.md）与 `expected.dashboard` 2.7.0 更新；`release-check.test.mjs` 期望同步。
- `quality-store.test.mjs`、`v27-rules.test.mjs` 中“已安装客户端”断言由 2.5.0 构建改为综合构建；2.5.0 构建的边界断言保留。
- `.gitignore` 增加 `.product/releases/`，发行归档不提交。

## 验证（Node 24.22.3，Linux，DSH 0.4.0-rc.2）

- `node build.mjs` 写出 `dashboard/client.js`，摘要等于综合候选 `32a92d55…`。
- `node regression.mjs` 退出码 0：165/165（legacy 14 + structured 151）。
- `node --test release-check.test.mjs quality-store.test.mjs v27-rules.test.mjs`：40/40。
- `node release-check.mjs source "$PWD" 0.4.0-rc.2`：12/12，`preflightPassed:true`，五类阻断项保持。
- 发行归档 `.product/releases/product-mode-2.7.0.tar.gz`，SHA-256 `5ffd32fb8052f5a686e5370fca7c87f73524454f2f5d97d3d8cd530ccc682d2d`，92264 字节，12 文件；解压到隔离临时目录后 `release-check.mjs copy` 12/12。
- 真实宿主（用户重启后）：DSH 0.4.0-rc.2、宿主 Node 24.22.3（`DSH_NODE_EXECUTABLE` 确认），宿主 Node 下 `node regression.mjs` 再跑 165/165；用户确认产品概览显示 2.7.0，且 2.7.0 版本工作区出现「全项目迁移 · 手动元数据预检」「下一步 · 阶段、审批、中断、反馈与调度（本机只读）」「质量与复测」面板（E4，用户反馈）。
- 未验：干净安装、真实跨机、回滚实测、正式对外发布（未授权）。

## 回退

未提交前 `git restore` 下列文件（旧字节摘要）：`dashboard/client.js` `b0fa8be4…`（160755 字节）、`dashboard/package.json` `c4c6400b…`、`V2.md` `0b9a221c…`、`README.md` `dc27b40f…`、`build.mjs` `0d289e52…`、`release-check.mjs` `ad69182a…`、`release-check.test.mjs` `b9219189…`；`quality-store.test.mjs` `568f10cc…`、`v27-rules.test.mjs` `7d5d53f9…` 与 `.product` 记录一并还原。回退到 2.5.0 时按 V2.md/D-014 处理共享审核事件，不直接降级旧工具。

## 后续待办

- 真实宿主重启后加载 2.7.0 并核对概览/工作台（E4）。
- 干净安装、真实跨机恢复、回滚实测、正式对外发布与提交推送授权。
- V3.0 立项范围确认。
