# Product Mode 2.8.0 · 2026-12-31 正式发布说明

已发布：https://github.com/hal0516/dsh-product-mode/releases/tag/v2.8.0 （2026-12-31，D-031；附件 `product-mode-2.8.0.tar.gz`）。

D-026 立项、D-028 本机签收（接受未验项）、D-029 升版与发布准备。工作台 2.8.0（综合构建 `32a92d555e6a5b01a9690c59591c16ff8bbf66900774d32ba265992b3d25a6e4`，194444 字节），根 bundle `@local/product-dashboard 2.8.0`，独立预设 1.0.0。

## 安装

- **推荐**：DSH「设置 → 插件 → 添加插件」输入 `https://github.com/hal0516/dsh-product-mode`（或 `github:hal0516/dsh-product-mode`），一次安装产品研发预设与工作台。
- 已装本地两包时，先移除 `@local/dsh-product-mode`（本地预设链接）与 `@local/product-dashboard`（本地工作台链接），再装 GitHub 地址版本，避免重复插件行。
- 本地两目录安装仍可用；详细用法见 [docs/USAGE.md](../../../docs/USAGE.md)。

## 本版内容

- 根 `package.json` 作为单一 DSH bundle：`dsh.bundle.patch` 复用 `preset/cordis.patch.yml` 与 `dashboard/cordis.patch.yml`，`exports["./client"]` 指向 `dashboard/client.js`，根 `index.mjs` 为 host 入口；不写 `type: module`。
- 新增 `bundle-install.test.mjs`（2 项）纳入回归；`regression.mjs` 的计划一致性检查扩展到 2.8.0。
- README 安装说明与 `.product/iterations/v2.8.0/PLAN.md` 更新。
- 新增 [详细使用文档](../../../docs/USAGE.md)：安装、产品初始化、工作方式、迭代记录、工作台、本地工具、迁移、已知限制与版本速览。
- 版本号：根包与 `dashboard/package.json` 2.8.0；`dashboard/client.js` 内容未变（仍为 32a92d55…）；`V2.md` 标题与 2.8.0 说明更新。

## 验证（2026-12-31，Linux，DSH 0.4.0-rc.2，Node 24.22.3）

- `node regression.mjs`：167/167（legacy 14 + structured 153）。
- `node --test release-check.test.mjs bundle-install.test.mjs`：7/7。
- `node release-check.mjs source "$PWD" 0.4.0-rc.2`：12/12，`preflightPassed:true`。
- 发行归档 `.product/releases/product-mode-2.8.0.tar.gz`，SHA-256 `441945f7f3c6e065ab3d0c47a4e5887b61262fbf9ab4d105aa2776f745b7c63c`，92480 字节，12 文件；解压到隔离临时目录后 `release-check.mjs copy` 12/12。
- 隔离 profile E3：`dsh plugin --profile pm28-test add github:hal0516/dsh-product-mode` 后 `--dump-config` 含 `preset-product-mode`（product-mode 预设）与 `product-dashboard` 两行；测试 profile 已删除。
- 未验（D-028 接受）：真实「添加插件」对话框输入 GitHub 地址安装、旧本地两包切换与重复行、根包安装进真实宿主后的模块加载与实际渲染；跨机、干净安装、回滚实测。R-015 保持开放。

## 回退

- 回到 2.7.0：`git checkout 74c1ad3 -- package.json dashboard/package.json V2.md release-check.mjs release-check.test.mjs` 并移除根 `index.mjs`、`docs/USAGE.md`、`bundle-install.test.mjs`（或直接部署 74c1ad3）；根包 2.7.0 `f8002949…` 等旧摘要见提交 74c1ad3。
- 已在 profile 安装 GitHub 版本回退：在插件列表移除 `@local/product-dashboard` 后按旧方式安装本地 `preset`、`dashboard` 两目录；不要同时保留两种安装。
- 共享审核事件产生后不直接降级旧工具（见 V2.md / D-014）。
- 发行归档与回滚副本位于 `.product/releases/`（未提交，已 gitignore）。

## 后续待办

- 用户创建 GitHub Release（`v2.8.0` tag 与说明）；本环境无 GitHub API 凭据。
- 真实对话框安装与旧两包切换 E4；跨机、干净安装、回滚实测。
- V3.0 范围提案待用户确认。
