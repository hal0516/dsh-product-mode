# Product Mode 2.5.0 · 2026-12-31 本机发行

D-018 本机签收、D-019 升版、D-020 源码同步、D-021 授权发布。工作台 2.5.0，独立预设 1.0.0。新增质量管理与研发效率（PM-29~32）、独立签收登记（方案 A）、测试尝试强制登记。未对外发布。

本机归档 `/root/pm26-v25-release/product-mode-2.5.0.tar.gz`，SHA-256 `75698406439259b6ae385d191cde7cf8f3b31596a2150b94d8bce52f10f8847e`。12 个运行文件；无项目数据、测试、私人配置。

Linux Node 24.22.3，DSH 0.4.0-rc.2。与 2.4.0 相比：dashboard/package.json 2.5.0、dashboard/client.js `b0fa8be4f35775915b7afe5815852ca238c4b583f83c400e1de0211c1fe00ef3`（160755 字节）、V2.md 更新。发行检查 source/copy 12/12，演练副本 12/12，本机隔离目录独立安装预检 12/12、board-cli 独立运行 revision 0。完整回归 164 passed。

回退：降至 2.4.0 用 D-019 备份（client.js `54b47988…`、package.json、V2.md）。真实宿主安装、跨机恢复、干净 DSH 安装仍未验，releaseReady=false。正式对外发布另授权。
