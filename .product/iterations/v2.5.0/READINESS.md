# V2.5.0 验收准备矩阵

第 27 轮 · D-017 最新范围见 [实施与技术复核](IMPLEMENTATION.md)。真页 E4 已完成：切换（质量面板出现）、点击「读取」（空态、未签收、无崩溃）与回退（面板消失）。版本切换与目标隔离真页点击未单独执行（E2 已覆盖）。矩阵之后保留历史快照；复核以最新清单和命令为准。

**结论：离线构建及文件级回退通过；整版暂不放行。** 本文不是用户签收、安装包或发布批准。当前实际工作台仍是 2.4.0。范围见 [原始需求](PLAN.md#L10-L13)，D-016。AI 负责人承担验证，用户仅作产品和权限决定。

## 逐项结论

|编号|验收条件|本机实际证据|结论与去向|
|---|---|---|---|
|PM-29|会话审查命令和范围后实跑；基线、计数、时间、退出及异常可核|E2/E3：CLI 预览、空套件、跳过、输出上限、超时和 SIGINT；正式尝试先登记，丢失报告、迟到和同头旧码均阻断；重跑不清除未对账异常|部分通过。核对单、追加对账及凭据漂移已复验。真页未验；不防人为删除完整尾部|
|PM-30|缺陷对应任务、修复人和用例，非实现者复测才能关闭，重现再开|E2/E3：新夹具关单和复查各两项异常逐项阻断，#14 正式失败重开；前期[独立分工记录](INDEPENDENT.md)仅作旧基线分工证据|部分通过。新临时夹具的标识与摘要非身份认证，真实来源和真页仍未验|
|PM-31|显示缺口、漂移及阻断；技术与用户签收分开，须明确确认版本与证据|E2/E3：方案 A 冻结计划，证据包绑定最新归档、尝试及对账头；双记录核对仅作未认证显示。六版回看见[候选门禁](GATE.md)|部分通过。CLI 生成未签收包、记录匹配和失效已测；真页及实际用户签收未验，不替用户登记|
|PM-32|按复杂度及实际型号分组，去重、列分母和未知、统计首审与耗时|E2/E3：历史 32 个前缀，L2 共 5 个样本，3 首过、2 首退，排除 1 未审停止；中位数分别 302160、1008218 ms。均无已认证实际型号|部分通过。合成分组不能证明实际型号；5 个均列未知。缺可信回执与真页，不能据此比较模型表现|

## 第 22 轮 · 报告丢失与恢复

Node 24.22.3，`node --test --test-name-pattern='lost report' quality-store.test.mjs`。仅新夹具：#2 已有一次通过；另一次通过只预览，未归档。在同一头和同一选定源码下注入失败，测试写入到达标记，运行器退出 1，主动丢弃 stdout 模拟报告未送达。空报告被拒，已归档报告重提被拒。但未归档的旧报告仍能生成相同审核码：审核码没有尝试顺序信息。未用旧报告写入。预览结果明确仅为提案，要求另核最新报告；写入回执限定归档，均不证明最新执行成功。

AI 负责人操作规则：丢报告或执行次序不明立即停止交接、保留异常事实、弃用同头全部旧预览及审核码。查明失败原因，真实缺陷先登记和修复，不得重跑洗掉失败。此次确认是夹具开关后解除注入，重新预览、执行并直接收取报告；新运行号不同，套件摘要相同，旧码配新报告被拒。新审核后归档 #3，核对运行号一致，旧核对单与旧报告均拒绝；仍未签收。未测进程硬终止。未持久化每次启动，不能自动撤销同头旧码；不能据此自动验收或关单。若要求强制撤销，须先决定启动登记、异常恢复和旧基线兼容方案。

当前本机快照 `/root/pm25-build-0sHvOq`，70 项清单摘要 `85970358bf4887dabc3cff29aa5f41bba66e4e2fc85e61eccd243717050d27cb`。沿用下方复核命令换目录。相对第 21 轮只变核对工具、测试和计划快照，两版客户端字节一致。联合 131/131，隔离 43/43，不重复计数。PM-30 身份、PM-31 登记来源、PM-32 实际型号和真页前置均未解决，整版不放行。

## 第 21 轮 · 最新执行与归档分开核对

`node --test --test-name-pattern='archived pass' quality-store.test.mjs` 由负责人及独审分别实跑。新临时项目归档 2/2 后，选定源码、测试与计划不变，用清单外标记注入 1500 ms 超时、收到就绪标记后向专用运行器发 SIGINT、测试进程提前 exit(0)。三次绑定同一 #2，运行器均退出 1，review 均拒绝 INCOMPLETE。历史通过保留、归档阻断为空；不是最新运行成功，也未发生自动签收。

check 和 status 新增 assessmentScope=archived-records-only、latestAttemptVerified=false、latestAttemptStatus=null，check 要求 latest-attempt-evidence。候选摘要及提示经静态复核。AI 负责人须在验收前另核受控执行顺序、报告、绑定前头、基线、用例和归档；缺报告、异常或无法证明顺序即停，不能单用 blockers 或 recordedCasesPassed。无自动尝试日志，不能发现未上报的执行。

替代下方旧快照的本机目录 `/root/pm25-build-CpzBKO`，清单摘要 `1fa3e25d34a8a9f806698dbb6a7ce7118cd5d6bbf186eb7b9f26b346e76e0a23`，70 项，沿用下方命令换目录。质量候选 160702 字节，SHA-256 `e652ceb734fbbd1544bbeb82dd7cd159ab7bd825dc22a42678b02be87148fcf3`。仅视图、核对工具及相应测试和计划快照更新；正式版不变。隔离 42/42、联合 130/130。未安装。

第 17 轮原固定清单变更前已重验。变更后仅研发根 quality-store.mjs 与固定摘要不同，原命令应停止；旧档不重写。复核旧工具时将 fixed.sha256 中研发根前缀只在内存中替换为第 20 轮 source 绝对路径，其他项仍以原夹具为根，逐项核摘要。已据此对原夹具 #8 用两版工具只读 check，除上述新增字段及 requires 新增首项外结果相同，未签收。

## 第 20 轮 · 独立复建和差异（历史）

Linux、Node 24.22.3，public-main，HEAD 938258fe0a0a98b675dc6d701a2e789ba3ef4d58。包含未跟踪源码，不是可发布提交。冻结目录 `/root/pm25-build-4A6L9s` 为本机证据，不可整体分发。manifest.sha256 摘要 `7da23df03bdaef00a43bef22536725f55c55f5e286c644cc146fc5a20ee1b551`。独审 70 项逐一吻合，无额外文件或链接。

- source：22 个白名单文件，含构建器、客户端模块和会话工具，无研发计划或测试记录。仅用 `compose()` 和 `compose({candidate:'2.5.0'})`；两路在隔离源与工作区均逐字节相同。不要在运行包根直接执行构建写入。
- compiled：v24.js 115888 字节，SHA-256 `54b4798849148c564a8fc881e1ae6975009e682c408f726b2c6225e815a2373e`；v25.js 160377 字节，`bb45a9e1e02bf0c232fbfaf8b1782592d05d3d8c3f48da727c7ef35d0b13e9c2`。七处差异：读取范围、本地参数、面板挂载、五模块代码、签收字段、计划快照、工作区参数。无迁移及路由面板。未安装。
- checks：34 个测试用文件，含六版计划快照，非交付物。隔离套件 41/41，启动前排除需额外两个计划的四版编号对照。工作区联合回归另含该项，129/129（82+5+42），17.128 秒；不是 170 个不同用例。三项旧模拟界面用例按原约定排除。
- rollback：来自 [V2.4 最终解包件](../v2.4.0/RELEASE.md)，12/12。另在 `/root/pm25-restore-ZfIGbZ` 用候选替换副本中唯一客户端，正式预检只报 `DIFFERENT:dashboard/client.js`，恢复后 12/12。正式归档 SHA-256 与 RELEASE 一致，alpha.4 备用副本 12/12。真实宿主安装与回滚未测，releaseReady=false。不得降至 alpha.3。

## 复核命令与停止条件

先核实目录、工具及清单来源和上述摘要；只在受信本地环境执行。以下检查不切换工作台：

```sh
cd /root/pm25-build-4A6L9s
sha256sum manifest.sha256
sha256sum -c manifest.sha256
(cd source && node --input-type=module -e "import {compose} from './build.mjs';import fs from 'node:fs';import assert from 'node:assert/strict';for(const [candidate,name] of [[false,'v24'],['2.5.0','v25']])assert.equal(compose({candidate}),fs.readFileSync('../compiled/'+name+'.js','utf8'))")
(cd checks && node --test --test-skip-pattern='PM-31 strict IDs and quality comparisons agree on all four working plans' quality*.test.mjs)
cd /root/product-mode
node release-check.mjs copy /root/pm25-build-4A6L9s/rollback 0.4.0-rc.2
node --test --test-skip-pattern='PM-02 refresh|PM-03 stale|built factory' test.mjs board.test.mjs board-cli.test.mjs dispatch.test.mjs team-pilot/summary.test.mjs monitor.test.mjs run-reader.test.mjs quality.test.mjs quality-run.test.mjs quality-stats.test.mjs quality-report.test.mjs quality-store.test.mjs release-check.test.mjs
```

摘要漂移、误绑身份、旧证据被采信、错版交接或历史损坏均停止相关操作，保留现场。变更后重新冻结，不覆盖本轮记录。实机前必须另获切换与回退授权，确认可用受控操作通道；场景、风险与失败处置见 GATE。当前不提交、推送、发布或重启演练。
