# V2.7.0 本机验收报告 · 2026-12-31

## 本机签收

- 用户签收：本机已正式签收（2026-12-31，D-023）
- 版本：2.7.0
- 冻结计划：PLAN.md SHA-256 `06715176287c3ac8ae0cfec640aad409aeb0febd35bfadb778f8d40fd52802c3`
- 规则：v27-rules.js `e2494e85b0cd8f11bf34754e87b7c5ef89a4ec434623c4b038c118a7c0735a35`、route-advice.js `650b979fcd9711016cb954cf99f37d1fb5ae61c58927e83baa74d6e260e98dc1`
- 反馈：feedback-review.mjs `52d88a3da9c149dab0e79e4450df1bf321a1e64807803b988435a6f7040458aa`、feedback-store.mjs `ec6edb4b78f4d37255022bbf8a56a87b7868e4de286047eba7084a986c47f8ee`
- 现用工作台：2.5.0（`b0fa8be4f35775915b7afe5815852ca238c4b583f83c400e1de0211c1fe00ef3`）

## 验收范围与证据

|需求|结论|证据层级|
|---|---|---|
|PM-38 阶段推进|通过（规则）|E2：stageGate 累计阶段与独立评审断言|
|PM-39 审批核对|通过（规则）|E2：approvalCheck 过期/漂移/复用拒绝|
|PM-40 异常恢复|通过（规则）|E2：reconcile 128 组组合，127 阻断|
|PM-41 反馈纠偏|通过（规则+持久化）|E2：feedbackReview/Batch 12/12、feedback-store 2/2；独立挑战 R1 修复|
|PM-42 调度建议|通过（规则）|E2：routeAdvice 11/11，均无推荐|

## 独立挑战

多反馈交叉核验发现共享开案证据（opening↔opening）遗漏，已修复并补测试；循环依赖去重为既定行为。

## 已知限制（不因签收消除）

- PM-38/39 真实宿主授权来源与消费未验。
- PM-40 真实跨轮及重开页面验证未验。
- PM-42 实际型号证据未验（依赖 PM-32）。
- 真页断点恢复未验。

## 签收依据

本报告与决策记录 D-023 绑定版本、计划、规则/存储摘要及验证证据。签收是用户的验收决定，不等于发布或对外授权。
