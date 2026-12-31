# Product Mode · 产品研发模式

面向 DeepSeek Harness 的产品研发预设和可视化工作台。**2.8.0 本机已签收，GitHub 地址一次安装。** 支持版本回看、需求与设计关联、评审、任务、风险和历史恢复预览；工作台另含质量与复测、全项目迁移、阶段/审批/中断/反馈/调度只读核对面板。工作台仅暂存草稿，正式变更须在产品会话中预览并逐单确认。团队监控可核对直属子会话和模型请求头；收件不启动 Agent，干预申请不发送指令。详细用法见 [详细使用文档](docs/USAGE.md)。

## 快速开始

1. 本轮验证环境为 Linux、DSH Web 0.4.0-rc.2 和 Node.js 24.22.3，其他环境需重新核验。源码仓库仍可克隆到长期保留的目录用于开发。
2. 两种安装方式二选一，不要同时启用：在 DSH「设置 → 插件 → 添加插件」输入 GitHub 仓库地址 `https://github.com/hal0516/dsh-product-mode`（或 `github:hal0516/dsh-product-mode`），一次安装预设与工作台；或通过插件管理器安装本地 `preset`、`dashboard` 两个目录。已启用本地两包时，先从插件列表移除 `@local/dsh-product-mode` 与 `@local/product-dashboard` 再安装 GitHub 地址版本，避免重复插入插件行。本地安装源不要移动；`workflow.txt` 供查阅，实际规则内嵌在预设中。
3. 新建产品研发模式会话，打开「产品概览」。安装、使用与一键自测见 [工作台指南](V2.md)。本仓库的 `.product` 是 Product Mode 自身的研发记录，不要覆盖其他产品的数据。请勿向公开仓库提交密钥、个人数据或其他项目的工作记录。

## 开发与验证

开发负责人可在本仓库运行 `node regression.mjs` 检查当前构建语法、迭代文档及含 V2.5 预研的非界面回归。仅限已审查可信源码的 Linux / Node 24.22.3 环境，不是沙箱，不操作浏览器或执行签收。`node build.mjs` 重建现用 2.7.0 综合构建（含迁移与只读评审面板）；下方命令另单独验证其基线。

```sh
node build.mjs
node --check dashboard/client.js
node --test --test-skip-pattern='PM-02 refresh|PM-03 stale|built factory' test.mjs board.test.mjs board-cli.test.mjs dispatch.test.mjs team-pilot/summary.test.mjs monitor.test.mjs run-reader.test.mjs
```

上述命令执行非界面回归，不含三个模拟界面用例。真实页面在本地目标版本工作区点击「运行自测」。参见 [研发路线](.product/ROADMAP.md) 和 [本版验收证据](.product/iterations/v2.4.0/ACCEPTANCE.md)。

## 在自己的产品中使用

新建会话，选择「产品研发模式」，指定一个独立项目根。示例：“用协作级别初始化这个产品，先整理目标、首版范围和验收标准。” 可说“切换到引导/自主/协作”。这是工作流约定，不更改系统权限。多会话交接前要求更新 .product/STATUS.md，避免并行编辑同一文件。新会话说“读取产品记录，核对当前代码，继续上次工作”。

## 产品迁移（Python 3.8+，Git）

**不要仅凭旧工具输出“完成”判断可迁移。** 旧工具对特殊空白分支名、索引中隐藏的改动可能误判。开发仓库另有 Linux 本地只读校验工具（未打入现用版）。先用 `python3 -IB migration-check.py preview --trusted-root ABS` 查看当前项目元数据，核对阻断项和排除项；没有提示也不是内容验证。仅对已独立审查的可信静止仓库和历史，才可用 `python3 -IB migration-check.py record --trusted-root ABS --reviewed-content` 核对已跟踪字节和 Git 对象，另存其输出中的 `record` 对象作为可信对照，不写入项目。导出后再次比对源。恢复到不同绝对路径的新目录后，将原 `record` 对象从标准输入提供给 `python3 -IB migration-check.py compare --trusted-root NEW_ABS --reviewed-content`，须退出 0 且 `branch_content_matches` 为 true。清单不是签名，也不能证明历史无敏感内容。检查失败保留原环境与现场，不能跳过校验继续使用。

先让 AI 完成交接，暂停其他写入。审查并提交代码、.product/PRODUCT.md、.product/STATUS.md 和迭代资料。必须在本地分支，使用完整 Git 仓库。检查忽略规则，确认需要的记录已跟踪。历史可能含敏感信息，仅私下传输可信包。以下命令在工具包目录运行，路径换成自己的；Windows 可用 py -3 替代 python3。

```
python3 product.py export "旧电脑的产品根目录" "仓库外的新文件.bundle"
python3 product.py import "复制到新电脑的文件.bundle" "尚不存在的新产品目录"
```

保留成功输出的提交号，两端应相同。失败时不要使用残留输出，重试换新路径。新电脑在恢复目录开启产品研发模式，恢复依赖、本地配置和远程仓库地址，重跑测试后再停用旧环境。

仅迁移当前分支及可达提交，不含其他分支、标签引用、stash、忽略文件、LFS 实体、子模块仓库、外部数据库、DSH 聊天历史、账号及本机设置。需要时另行备份。没有使用 Git 时，可停写后用可信备份工具复制整个项目（含隐藏的 .product），单独检查敏感文件。
