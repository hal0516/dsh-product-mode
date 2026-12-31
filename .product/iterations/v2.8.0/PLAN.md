# V2.8.0 · GitHub 地址一次安装（立项，未签收）

- 状态：立项（D-026），实施中
- 用户签收：未签收
- 范围：C02；R-003/004/008/011/015；D-005/024/025。目标：在 DSH「添加插件」输入 GitHub 仓库地址即可一次安装本产品的预设与工作台；不改变现有本地两包安装与 12 文件发行归档，不自动提交、推送或发布。编号 PM-43～47 已用于 V3.0 草案，本版从 PM-48 起。

|编号|前置与操作|预期|
|---|---|---|
|PM-48 GitHub 地址一次安装|在 DSH 插件管理器的「添加插件」输入本仓库 GitHub 地址（或 `github:hal0516/dsh-product-mode`），核对安装后的 profile 依赖与 bundles；再测试不可达地址、非仓库地址与引擎不兼容版本|仓库根包声明 `dsh.bundle` 并同时插入 `preset-product-mode` 与 `product-dashboard` 两行，安装后预设与工作台都出现；根包名与客户端模块 id 一致，`./client` 指向现有综合构建；错误地址/不兼容引擎拒绝并说明，不自动改宿主配置|
|PM-49 安装方式切换与重复行|已有本地 `@local/dsh-product-mode`、`@local/product-dashboard` 两个 link 包时，改从 GitHub 地址安装；反向卸载 GitHub 包后装回本地两包|文档明确二选一；切换前移除旧包；不同时启用重复的 `preset-product-mode` 或 `product-dashboard` 行；切换后产品概览与工作台仍可用，不自动迁移或覆盖产品数据|
|PM-50 本地安装与发行不回归|继续用本地 preset/dashboard 两目录安装；对 12 文件发行归档运行 `release-check` source/copy 与回归|根包变更不改变 dashboard 客户端与 12 文件发行摘要；本地安装、逐次发行检查与回归保持通过；根 `package.json` 不声明 `type: module`，根下 CommonJS `.js` 与现有 ESM 导入不受影响|

设计：仓库根 `package.json` 作为 DSH bundle：`name` 保持 `@local/product-dashboard`（现有客户端 `dashboard/client.js` 注册 id 写死为该名称）；`dsh.bundle.patch` 为 `["preset/cordis.patch.yml","dashboard/cordis.patch.yml"]`，复用现有两包补丁；`exports["./client"]` 指向 `dashboard/client.js`，`exports["."]` 指向新增根 `index.mjs`（仅空 `apply`，与 dashboard 的 host 入口一致）；`dsh.client` 与 dashboard 包一致。不写 `"type":"module"`，避免根下 CommonJS `.js` 被改写语义。`files` 列出安装所需文件。切换与失败状态（不可达、非仓库、引擎不兼容、重复行）在 README/V2.md 明示；根包版本随 `dashboard/package.json`。已知边界：真实 GitHub 安装需要提交并推送到公开 main 后验证，推送另需授权；单包安装后旧的本地两包需手动移除。

验收：以静态测试与本地包安装/解包验证根 bundle；真实 GitHub 地址安装与两方式切换以真实宿主 E4 记录；用户确认前不发布、不提交。

## 实施与验证（2026-12-31）

- 根 `package.json`（bundle，包名 `@local/product-dashboard` 2.7.0，双补丁，exports `./client`→`dashboard/client.js`、`.`→根 `index.mjs`，无 `type`）与根 `index.mjs`（空 `apply`）已实现；新增 `bundle-install.test.mjs`（2 项断言）并加入 `regression.mjs` 套件，计划一致性检查扩展到 2.8.0。
- E2：`node --test bundle-install.test.mjs` 2/2；`node regression.mjs` 退出码 0，167/167（legacy 14 + structured 153）；原 165 项全部保持，新增 2 项通过。
- E3（本地 git 规格，模拟 GitHub 安装）：从工作树复制到临时 git 仓库，`pnpm add git+file:///tmp/pm28-repo` 得到 `@local/product-dashboard 2.7.0`；安装包含 `preset/cordis.patch.yml`、`dashboard/cordis.patch.yml`、`dashboard/client.js`（194444 字节）与 `index.mjs`，manifest 的 `dsh.bundle.patch` 与 `exports` 完整。
- 对照（现状问题）：`pnpm add github:hal0516/dsh-product-mode` 得到 pnpm 占位包（`@hal0516/dsh-product-mode 0.0.0`，无 `dsh.bundle`）。
- 未验：真实 GitHub 地址在 DSH「添加插件」安装、旧本地两包切换与重复行检查（E4，需提交推送）；根 `package.json` 在真实宿主安装后的模块加载；V2.8.0 升版与发行不在本轮。
- 文档：README 安装说明改为 GitHub 地址一次安装 / 本地两目录二选一；V2.md 保持 2.7.0 发行文本（避免改变已记录归档摘要），待 V2.8.0 升版时更新。

## 隔离 profile 安装验证（2026-12-31）

- E3：`dsh plugin --profile pm28-test add github:hal0516/dsh-product-mode` 初始化隔离 profile 并安装，manifest 记录 `"@local/product-dashboard": "github:hal0516/dsh-product-mode"`，bundles 自动加入 `@local/product-dashboard`。
- E3：`dsh --profile pm28-test --dump-config` 退出码 0（572 行），合成配置含 `id: preset-product-mode`（`id: product-mode` 预设）与 `id: product-dashboard`（`name: '@local/product-dashboard'`）两行，来自同一仓库包。
- 测试 profile `pm28-test` 已删除；现用 web profile 未改动（仍为本地两链接包）。E4：真实「添加插件」对话框安装与旧两包切换仍待用户实测。
