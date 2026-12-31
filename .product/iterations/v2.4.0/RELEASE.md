# Product Mode 2.4.0 · 2026-12-31 本机发行准备

D-015 本机签收、D-016 升版。工作台 2.4.0，预设 1.0.0。提供团队编排、并发与独立写区、阻塞补充、停稳重派、迟到隔离、退回复验及共同审核。工作台预览与监控，CLI 确认登记，父会话投递；请求头不证明后端版本。未对外发布。

最终本机归档 `/root/pm-v24-B0cpdj/product-mode-2.4.0.tar.gz`，SHA-256 `e3220c53c01a63e20fdd266f5933c0b10b1cf39ca46d0143f92b69492670f041`。同目录 final.sha256 为 12 个运行文件摘要；以归档及 verify 下解包件为准，早期 2.4.0 目录的指南已过时。无项目数据、测试、私人配置或后续候选。非源码包，不是产品数据备份。

Linux Node 24.22.3，DSH 0.4.0-rc.2 验收环境。与 alpha4 相比仅 dashboard/package.json 版本和 V2.md 变更。E1 独立审查归档逐文件摘要、类型及路径；隔离源码构建等同签收客户端 54b47988。README 非界面回归 82/82；`node --test release-check.test.mjs` 5/5；`node release-check.mjs copy /root/pm-v24-B0cpdj/verify/product-mode-2.4.0 0.4.0-rc.2` 12/12，releaseReady=false。E2/临时 CLI E3，不宣称新宿主 E4。

回退：停止派发、保全台账，核实在途工作和授权后，使用同目录 alpha4 与 alpha4.sha256 成套恢复。隔离解包件回退后 12/12 字节一致，未替换真实安装。禁止降至 alpha.3。正式发布前仍需隔离可追溯源码与提交、干净安装及升级、真实回滚与页面复验、正式制品复核和单独授权；不得整树提交。
