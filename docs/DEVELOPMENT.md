# 开发与验证（维护者）

本仓库同时包含工具源码与 Product Mode 自身的研发记录（`.product/`、测试与发布工具）。这些开发资料不随 GitHub 地址安装进入用户插件包——根 `package.json` 的 `files` 只包含工具文件与用户文档（`README.md`、`V2.md`、`docs/USAGE.md`）。

## 环境

Linux、DSH Web 0.4.0-rc.2、Node.js 24.22.3；Python 3.8+ 与 Git 仅用于迁移与发布工具。仅在已独立审查的可信源码上运行这些工具，它们不是沙箱。

## 构建与回归

```sh
node build.mjs                 # 重建 2.8.0 综合构建（含迁移与只读评审面板）
node --check dashboard/client.js
node regression.mjs            # 非界面回归：构建语法、迭代文档与测试套件
node --test --test-skip-pattern='PM-02 refresh|PM-03 stale|built factory' test.mjs board.test.mjs board-cli.test.mjs dispatch.test.mjs team-pilot/summary.test.mjs monitor.test.mjs run-reader.test.mjs
```

`regression.mjs` 当前 167 项（legacy 14 + structured 153）。真实页面在本地目标版本工作区点击「运行自测」；该自测不检查正式数据或写入权限。参见 [研发路线](../.product/ROADMAP.md)、[决策](../.product/DECISIONS.md) 与各版本 `ACCEPTANCE.md`。

## 目录

- `preset/`：产品研发模式预设 bundle；`dashboard/`：产品工作台插件（源码模块 + `client.js` 构建产物）。
- 根 `package.json`：单一 DSH bundle（GitHub 地址安装），`index.mjs` 为 host 入口，`bundle-install.test.mjs` 覆盖其清单与补丁。
- `board-cli.mjs`、`quality-*.mjs`、`feedback-*.mjs`、`v27-rules.js`、`route-advice.js`、`migration-check.py`、`asset-inventory.py`、`product.py`、`release-check.mjs`：本地工具（不在 12 文件发行归档内）。
- `.product/`：Product Mode 自身的研发记录（状态、路线、决策、风险、迭代），不进入插件包；安装包通过 `files` 排除它。
- 用户文档：`README.md`、`docs/USAGE.md`、`V2.md`；发布说明在 `.product/iterations/<版本>/RELEASE.md`。

## 版本与发布

- 版本号同时写在根 `package.json` 与 `dashboard/package.json`；`V2.md` 标题与说明同步更新；`release-check.mjs` 的 pins 与 `expected.dashboard` 同步。
- 发行预检：`node release-check.mjs source "$PWD" 0.4.0-rc.2`。12 文件发行归档由 `preset/`、`dashboard/`、`board.js`、`board-cli.mjs`、`dispatch.js`、`team-run.mjs`、`product.py`、`V2.md` 生成，放在已忽略的 `.product/releases/`。
- 提交与推送到公开 main 需明确授权；公开提交使用 GitHub 隐私邮箱身份。发布（tag、GitHub Release）另需授权。

## 迁移与校验工具

**不要仅凭旧工具输出“完成”判断可迁移。** 旧工具对特殊空白分支名、索引中隐藏的改动可能误判。

- `python3 -IB migration-check.py preview --trusted-root ABS`：只读查看项目元数据，核对阻断项和排除项；没有提示也不是内容验证。
- 仅对已独立审查的可信静止仓库和历史，才可用 `python3 -IB migration-check.py record --trusted-root ABS --reviewed-content` 核对已跟踪字节和 Git 对象；另存输出中的 `record` 对象作为可信对照，不写入项目。导出后再次比对源。恢复到不同绝对路径的新目录后，把原 `record` 对象从标准输入提供给 `python3 -IB migration-check.py compare --trusted-root NEW_ABS --reviewed-content`，须退出 0 且 `branch_content_matches` 为 true。
- 清单不是签名，也不能证明历史无敏感内容。检查失败保留原环境与现场，不能跳过校验继续使用。
- `python3 -IB asset-inventory.py --trusted-root ABS`：只读资产盘点。

用户侧迁移命令（先让 AI 完成交接并停写，审查并提交代码与 `.product` 记录）：

```sh
python3 product.py export "旧电脑的产品根目录" "仓库外的新文件.bundle"
python3 product.py import "复制到新电脑的文件.bundle" "尚不存在的新产品目录"
```

保留成功输出的提交号，两端应相同；失败时不要使用残留输出，重试换新路径。导入后在新目录重跑测试再停用旧环境。仅迁移当前分支及可达提交，不含其他分支、标签引用、stash、忽略文件、LFS 实体、子模块仓库、外部数据库、DSH 聊天历史、账号及本机设置。没有使用 Git 时，可停写后用可信备份工具复制整个项目（含隐藏的 `.product`），单独检查敏感文件。详见 [详细使用文档](USAGE.md)。
