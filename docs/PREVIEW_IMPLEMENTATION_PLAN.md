# 松果谷 Preview 实施计划

## 当前起点

- 旧 day-109 世界保存在提交 `28fcb07` 和标签 `archive/legacy-day-109`。
- `preview` 分支不再把活跃 World 放在代码仓库。
- Workflow、Seed、World 的现行边界见 [WORLD_DATA_ARCHITECTURE.md](WORLD_DATA_ARCHITECTURE.md)。
- `seeds/pinecone-starter-v1` 是 provisional 内容包，不代表正式开镇设定。
- 当前没有创建持久的外部 World，没有执行付费调用或启用定时任务。

查看归档旧版时只读执行：

```bash
git show archive/legacy-day-109:db/world.json
git show archive/legacy-day-109:db/reports/day-109.md
```

## 已完成：外部 World 基础

- 修复默认测试发现，当前递归发现全部测试。
- 增加 `schemaVersion` 和加载前运行时校验。
- Seed 包含 lore、初始 state 和视觉素材；初始化复制出自包含 World。
- 使用 `data-root + world-id` 解析外部 World，校验 ID 防止路径逃逸。
- 实现 `world:init` 和 `status`。
- `day`、`analyze`、`suggest-note-prompt`、`art-prompt` 均读取所选外部 World。
- 天气随机源可注入；regression 在临时目录以 mock 确定性推进 10 天。
- 旧根目录 `db/`、`lore/`、`art/` 不再是活跃运行入口。

## 下一阶段：可靠提交

在创建正式 World 前完成：

1. 为 `day` 增加 `request-id` 幂等记录；相同 ID 与不同输入摘要冲突时拒绝。
2. 增加 World revision、写锁和乐观版本检查。
3. 设计 report/snapshot/state/run manifest 的可恢复提交协议；单文件 rename 不等于跨文件事务。
4. 注入每个写入阶段故障，证明恢复后最多提交一次。
5. 保存模型、模式、Prompt/schema/profile 版本、耗时和用量。
6. 为 LLM 调用增加超时、有限重试和预算边界。

## 后续：维护接口

- 只读 `context` 与改进后的 `analyze --json`；
- proposal/review schema 与 submit/accept；
- 有 TTL 的 guidance 和审计；
- 维护 Agent Skill；
- 最后才接非交互调度和外部 World Git 自动提交。

维护 Agent 不能直接改事实文件；正式变更必须经过带版本校验的统一命令。Skill 只是说明，不是安全边界。

## 正式开镇前验收

- 用户确认 approved Seed；
- mock 全链路和故障恢复通过；
- 用户确认真实模型与预算后执行 7–10 天隔离试验；
- 比较实验使用相同 Seed 和天气序列；
- 人工抽读事实一致性、自然动机、人物差异、合理延续和 note 可感知性；
- 外部 World Git 仓库、备份方式和恢复演练已确认；
- 最终将稳定 Workflow 合并到 `main`，实验 World 不进入代码仓库。

## 当前限制

- 尚无跨文件事务、锁或 request ID；
- 尚无 run manifest；
- 尚无 simulate/proposal/review/guidance/maintenance 命令；
- 尚未验证真实模型；
- 尚未创建外部世界数据仓库或正式 World。
