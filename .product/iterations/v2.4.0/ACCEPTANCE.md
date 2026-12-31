# Product Mode V2.4 本机整版技术验收与签收记录

2026-12-31 上海时间 · AI 研发负责人汇总，三路独立复核（首轮、B1/B2、代码）。对象为本机 2.4.0-alpha.4，路线 C05，D-008～014。本机七项技术通过，用户已正式签收（D-015）；未改号、未发布。非跨机或独立发行认证。

用户原文：“正式签收 V2.4 本机版本，认可本次验收报告及已明确的能力边界。暂不授权提交、推送或发布。”

## 1. 基线与复核方法

- /root/product-mode，public-main，HEAD 938258fe0a0a98b675dc6d701a2e789ba3ef4d58，含未提交和未跟踪文件。验收对象是下列工作区字节，不是 HEAD。Linux，Node 24.22.3，Git 2.25.1；真页记录 DSH 0.4.0-rc.2，Playwright 1.55.1、Chromium 140，UID 65534、启用沙箱。只读审查历史 E4，不重新配对。登录退出为用户确认 E0，未核服务端撤销。
- E1：包版本 2.4.0-alpha.4。默认 compose() 内存构建、dashboard/client.js 与本机安装路径字节一致，SHA-256 54b4798849148c564a8fc881e1ae6975009e682c408f726b2c6225e815a2373e。第二阶段 PLAN:2 记录同值。首阶段无另存的浏览器载入字节，不把它算作新客户端 E4。两份 tools.sha256 逐字相同，核当前文件 4/4；摘要不是历史执行签名。

|工具|SHA-256|
|---|---|
|board-cli.mjs|344062f770da2084fcfa58b5cd119c44563f29cce32e0238750556ca73b695f9|
|board.js|0ddad2d25d3f1ef042909e48b32bcc3013a3fef1e9a89ff4decc3fdc1e2e351d|
|dispatch.js|9a20c171153db441318c9d87fc6d01cb635e7822562d724b567ca977573f1b9d|
|team-run.mjs|1700fe263fc04cad54b4577daece41d2d337caec4b3db3da71e0da54c02a4134|

- 语法：node --check 分别检查客户端、CLI、team-run、dispatch、monitor、run-reader、team-view，通过。git diff --check 通过，原 V2.3 看板无跟踪差异。
- E2/临时项目 E3：`node --test --test-skip-pattern='PM-02 refresh|PM-03 stale|built factory' test.mjs board.test.mjs board-cli.test.mjs dispatch.test.mjs team-pilot/summary.test.mjs monitor.test.mjs run-reader.test.mjs`。V2.4 约定非界面套件 82/82，失败/取消/套件内跳过均 0，18.070 秒；启动前排除三条旧模拟界面用例，不能当成全浏览器覆盖。不运行后续版本开发套件。
- 只读 E3：两根分别以 root、version 2.4.0 调当前 board-cli.mjs team-status。逐号核 raw、收件及看板基线、checksum、previous 状态和转换（board-cli.mjs:153–178）。再逐行交叉核对。各根下 .product/iterations/v2.4.0/dispatch-local/runs/ 的编号 JSON 按序直接拼接原字节取 SHA-256，便于交接复查。不得重收或重登记。

## 2. 可追溯证据

**一 /root/product-mode-t04-O3YoLi**：710b44f9-2ebf-4619-8a58-8fcc00eea886，看板 #1，运行 #1–10，摘要 99e12b2c50cc032a9a603b7340b80e428108555afe1e09f66f5eb9dac95c87f3。旧 STATUS 和收件 started=false 只是早期快照。#3/4 记录父目录、描述及自身请求头，回合重叠 33.228 秒，非以登记时刻推算。#5/8 两文件实核摘要相符。#6 排除混淆身份与运行号的首报，#7 原人原轮次补充恢复，#9/10 同一 qa-check 审核且不同于执行者，重试 0。宿主原始会话未读取，首轮并行及历史测试数字为台账记载，不冒充本次独立实测。

**二 /root/product-mode-t04-stage2**：72545ae8-aadf-4301-8cb6-41d802655bbc（#1–15）与 68fbfb7e-8812-4df2-aa8b-55857b36ca16（#16–22）。看板 #2，运行 #22，摘要 9105d03e027434968f8ceaf621f3e37ace94ebd393f425fe956d2622a49d7430。当前状态与 events/live-reviewed.actual.json 深相等；3 reviewed、1 late、1 retry。下列文件除另注均相对 events/。

- B1：#5→7→8→10→12。送审前已明确 select 和 count 双入口；不是 count 失败。red.txt、fix.diff、green.txt：旧轮误入，筛选从小于等于改严格相等，10/12→12/12。原执行者同轮修，原独审复验。盲审安排见第二阶段 PLAN:41，未重读私有指令。
- B2：b2-paused.json、stable1/2.txt、b2-complete.json。协作检查点、回合结束、约 18 秒两次写集稳定采样，#6 停止后 #9 唯一重试，#11 新身份、新运行号及独占目录，#13/14 交付、复审。列表 1～20，6/6 为 #14 记载。received-old.json 原回执 03:48:26 UTC 产生，#13 后 04:31:36 取件，#15 归档旧轮，比较去尾换行后内容相符，b2 映射 B2。b2-reviewed.actual.json 与 old-late.actual.json 的 items 相同，重复拒绝见 final-check.txt。非网络迟到、非强杀；无在途作业依据现场核验及采样，不是持续写保护。qa-b2.json 标签仍指首次 B1，通过同单同审核 ID 和 #14 关联，不宣称 B2 另建审核会话。
- B3：page-second.log 终态回查 #15，旧执行者和审核者未误绑定。live-page.log 首次生成新单后信号监听失败；live-resumed.log 接续同号，无重复收件。automation/live-steps.cjs:8–10 实读 DOM；逐次复核状态文本、观测时刻在本事件后且早于下一事件（末次在 #22 后）、3 张卡及匹配。#16 占用未绑定；#17 运行、#18 待审、#19 退回、#20 返修、#21 重交、#22 通过。仅 #17/19/20 可干预。live-intent.json 对应 #17 补充。#19 独审 12/14；live-red.txt 负责人另测含混合用例 11/14，不能合并。live-fix.diff 去掉大小写转换，#22 原独审与 live-green.txt 负责人分别 14/14。测试对象是演练业务夹具，不是产品源代码缺陷。
- b1-fixed、b2-paused、b2-complete、qa-b2、live-id、live-qa-final 六份 JSON 投影共 15 条请求均 openai/gpt-6.3-astra medium。前两份 turn/start 和 turn/end 实算重叠 15,330 ms。只证明这些请求，不是提供商后端版本或全程认证；actualModel=null 正确。
- 第二根只读复跑：`node verify-live.mjs` 7/7，`node check.mjs` 12/12，`node live-check.mjs` 14/14，`sha256sum -c events/list.sha256` 1/1（只覆盖新轮列表，非全证据签名）。E4 来自当时实际页面，不是复跑脚本产生。

## 3. 整版矩阵（按原 PLAN:9–15）

|需求|预期、实现和失败边界|实证及结论|
|---|---|---|
|PM-19|team-view、dispatch 分配角色和范围，未选不算分派；执行者与产物对应|一 #3–10，二 #16–22 编排及绑定，E2/E3/E4 通过|
|PM-20|team-run:48–59 排容量、重占、范围和角色冲突，并发不是金额上限|二回合交集 15.330 秒；board-cli.test:437、609 容量与冲突，E2/E3 通过；未测极限负载|
|PM-21|monitor 生成申请，父会话送达，停止后才可重试，不采旧轮|一 #6–8，二 B2 与 B3；E3 通过，补充及控件 E4 通过，暂停重派非网页操作|
|PM-22|team-run、run-reader、monitor 区分当前、阻塞和迟到；重复、冲突、无证据不得推进|汇总测试及二 #14/15/22，E2/E3 通过，终态展示 E4 通过|
|PM-23|team-run:14–31、78–86 防自审、复审锁定，限同请求同指定角色跨任务共享|一 #9/10，二 B1、B2、B3；E2/E3 通过，B3 退回复审展示 E4 通过|
|PM-24|目录与授权求交、强度切换清空、撤权拒旧审核、无静默替换，历史仍可读|PLAN:70–80、board-cli.test:451–524 及监控测试 E2/临时 E3，真实请求 E3、页面核对 E4，本机通过；非异机认证|
|PM-25|已保存待办生成，预览不执行，CLI 分开审核收件；草稿、旧版、练习、冲突、重复拒绝|board-cli.test:406–450、734 起及三单原文/回执 E2/E3，B3 生成 E4 通过|

## 4. 技术裁定、发布说明草案及回滚

按 D-008 的本机分工，未发现阻断签收的产品缺陷。工作台负责生成编排和干预申请、监控与核对；经确认的 CLI 登记，父会话执行和送达。验收不含网页直接派工、自动强停、身份强认证、异机恢复、费用核算或持续使用 E5。R-009/010/013 本轮专项缺口已补，长期风险继续监控；R-003/011 在发布前复核。无新增风险接受或授权。

发布说明草案：新增多 Agent 角色及模型强度选择、独立写区与并行控制、阻塞补充、协作停稳后重派、旧轮隔离、成果核对和独立退回复验。修复同单指定共同审核者无法审核第二项。历史目录变化不自动替换指定模型；用户按次确认操作，D-012 不要求零增费证明。

**发布前清单（签收之后另获 D-016 升版及准备授权）**

1. 本机签收已完成。后续本机升版结果见 [发行记录](RELEASE.md)，签收基线不追改。
2. 发行负责人从混合工作区划出 V2.4 源码、依赖、构建、测试及说明，排除试验、演练、凭据与私有记录。12 项开发清单当前字节全符，但 HEAD 仅 6 相同，dashboard/package.json、dashboard/client.js、board-cli.mjs、V2.md 不同，dispatch.js、team-run.mjs 未跟踪。不能直接发布 HEAD 或整目录。
3. 经授权形成可追溯来源、独立干净构建及正式包摘要，复验安装、升级、历史只读、82 项回归及变更影响的真页链路。保留 alpha.4 完整兼容副本与数据备份，先在副本验证回滚。提交、推送、发布分别须明确授权。
4. 若身份误绑、旧轮推进、摘要漂移或历史不兼容：立即停派停写，核实在途任务，保留现场与全量日志。经授权恢复成套已验证兼容版本，在副本对照请求、轮次、审核者和 late 后再开放。alpha.3 不识别共享审核事件，禁止直接降级、删事件或用旧版覆盖；无法回放则保持只读并前向修复。
