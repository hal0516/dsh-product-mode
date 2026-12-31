# V2.8.0 本机验收报告 · 2026-12-31

## 本机签收

- 用户签收：本机已正式签收（2026-12-31，D-028；接受下列未验项）
- 版本：2.8.0（目标版本）；现用工作台包 2.7.0（综合构建 32a92d55…，194444 字节）
- 冻结计划：PLAN.md SHA-256 `5aa5d9dca362686d8e6887058f80c7c5cd224bd3cb4882405af9ecaa762c5db7`
- 提交：`21c7e0f`（升版、发行准备、V2.8.0 根 bundle）、`74c1ad3`（D-027 记录），已推送 main；本报告与后续记录另提交。

## 验收范围与证据

|需求|结论|证据层级|
|---|---|---|
|PM-48 GitHub 地址一次安装|通过（隔离 profile）|E2：bundle-install 2/2；E3：`dsh plugin --profile pm28-test add github:hal0516/dsh-product-mode` 安装后 `@local/product-dashboard` 以 github 规格入依赖并加入 bundles，`dsh --profile pm28-test --dump-config` 含 `preset-product-mode`（product-mode 预设）与 `product-dashboard` 两行；`pnpm add github:hal0516/dsh-product-mode` 得到 2.7.0 根包（双补丁、client 194444 字节、index.mjs）。真实「添加插件」对话框未点验|
|PM-49 安装方式切换与重复行|未验证|E2：本地两包静态检查通过；旧两包移除→GitHub 安装→反向切回、重复行拒绝未在真实 profile 实测|
|PM-50 本地安装与发行不回归|通过（本机）|E2/E3：`node regression.mjs` 167/167（legacy 14 + structured 153，原 165 项保持）；`node release-check.mjs source "$PWD" 0.4.0-rc.2` 12/12；根 `package.json` 未声明 `type: module`，根下 CommonJS `.js` 与现有 ESM 导入未变|

## 已知限制（不因签收消除）

- 真实 DSH「添加插件」对话框输入 GitHub 地址安装、旧本地两包（`@local/dsh-product-mode`、`@local/product-dashboard`）切换、重复 `preset-product-mode`/`product-dashboard` 行与卸载回退未实测（R-015 保持开放）。
- 根包安装进真实宿主后的模块加载只验证到 `--dump-config` 合成配置；实际会话中预设与工作台渲染未在隔离 profile 启动验证。
- 12 文件发行归档与 V2.md 保持 2.7.0 文本未改（D-025）；本版不改发行清单。
- 正式发布、对外通告、GitHub Release 另行授权。

## 签收依据

本报告绑定版本 2.8.0、冻结计划摘要、提交与上述证据。签收是用户的验收决定，不等于发布或对外授权。
