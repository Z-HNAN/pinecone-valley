# Workflow、Seed 与 World 数据架构

## 边界

松果谷现在分为三层：

1. **Workflow**：本代码仓库，负责 schema、校验、模型调用、每日编排和文件读写，不内置具体小镇内容。
2. **Seed**：可重复初始化的第 0 天内容包，包含世界观、初始状态和视觉素材。
3. **World**：Seed 的完整副本及其后续运行结果，位于外部 data root；每个 World 自带独立 Git 仓库。

Workflow 通过 `data-root + world-id` 选择 World，不能再从项目根目录隐式读取 `db/`、`lore/` 或 `art/`。

## 社区节历与历史兼容性

引擎共享[社区节历](COMMUNITY_STORIES.md)。schemaVersion 仍为 1。history 中的事件可选填 `story`，分别表示节日及筹备（festival）、邀请（invite）、小目标（goal）、推进（progress）或结束（close）。旧存档无需迁移。重载后根据相邻日期的记录推断进度，不从旧摘要猜测未完成的约定。

## Seed 契约

```text
seeds/<seed-id>/
  manifest.json
  lore/world.md
  state/world.json
  assets/illustration/
    style.md
    characters/<resident-id>/profile.md
    characters/<resident-id>/ref.png
    locations/<place-id>/profile.md
```

Seed 必须满足：

- `manifest.kind = seed`，包含格式版本、Seed ID、版本和 provisional/approved 状态；
- `state/world.json` 使用当前 schemaVersion；
- `day = 0`、`history = []`、`note = null`；
- 居民、地点和关系引用通过运行时校验；
- 不包含日报、snapshot 或运行日志。
- 初始化时严格核对初始居民、地点及视觉素材文件，并把整个 Seed 内容的 SHA-256 指纹写入 World manifest。

## World 契约

```text
<data-root>/worlds/<world-id>/
  .git/
  .gitignore
  manifest.json
  lore/world.md
  state/world.json
  assets/illustration/
  reports/
  daily-illustrations/
  snapshots/
  runs/
  proposals/
  reviews/
  guidance/
```

初始化会先在 `<data-root>/.staging` 复制并校验 Seed、创建独立 Git 仓库并提交第 0 天检查点，再 rename 到最终目录；已有 World 不覆盖。World 创建后独立演化，Seed 更新不会反向修改它。

具体人物与地点事实只写入 `state/world.json`。视觉 profile 只描述外观和画面特征，不能成为职业、性格或历史的唯一事实来源。

每日报告采用程序生成的固定日期与天气页头，模型只写事件标题和正文。`daily-illustrations/day-NNN.md` 是可直接交给本地 Agent 或外部生图模型的完整说明：含当日日报、视觉资料和 World 相对参考图路径；同名 `day-NNN.png` 是将来的成图。本 Workflow 不生成 PNG。日报与快照保存后尝试写入说明文件；缺素材或写入失败不回滚已成功的文字日，使用 `npm run art-brief -- --data-root <path> --world <id> --day <n>` 补建，已有文件不覆盖。`assets/illustration/` 只放稳定参考素材，不存每日产物。

`proposals/day-NNN.json` 保存模型提出的三条 note 候选；`proposals/approved-day-NNN.json` 保存人工或 Agent 的选择。批准不追写当日快照。采纳新地点时自动建立地点视觉 profile；采纳新居民必须先提供由可生图 Agent 准备的 PNG 参考图，再建立人物 profile 与参考图。已有资料不会覆盖；兴趣 Note 无需新素材。下一次 `day` 读取与当前 checkpoint 天数一致的批准文件，在新一天载入 pending note；目标日由每日 Workflow 将其加入正式状态。提案、批准文件与视觉素材随 World 的 Git 检查点保留，后续可审计。当前只支持一条 pending note。

## 每个 World 的 Git 规则

不要用 Git 分支或整个 data root 的一个仓库来区分 World；`worlds/<world-id>/.git` 是该 World 的独立历史。每日推进遵循：

```text
初始化 Seed → 自动提交第 0 天
→ 每次 day 先校验当前状态和最新 snapshot
→ 如所选 World 工作区有未提交改动，先把全部非忽略文件提交为检查点
→ 生成下一天，但不提交当天结果
→ 人工 review；若不满意，在再次运行 day 前撤销当天状态与新增文件
```

因此，再次运行 `day` 就表示接受上一次尚未提交的内容；即使新一天的模型调用后来失败，前一日检查点也已经提交。自动提交不推送远端，使用 `Pinecone Workflow` 身份。若当天生成的新日报和 snapshot 仍是未跟踪文件，单纯 `git restore` 或 `git reset` 不会删除它们；回退时需在该 World 内同时处理这两个明确文件。不要对整个 data root 执行 `git clean`。

已存在而没有 `.git` 的 World 不会被 `day` 暗中接管；先明确运行 `world:git-init`，它只会把当前完整状态提交为第一个检查点，不会伪造过去每天的 Git 历史。中断写入日志存在时禁止初始化或自动提交。

## CI

Workflow CI 只使用仓库内 Seed 或小型 fixture，在临时目录运行 mock，不连接真实 data root。外部世界仓库可以独立运行只读结构校验，但不应在 CI 中推进世界或调用付费模型。

## 尚未完成

- `day` 已有单 World 锁和中断写入日志恢复；尚未提供 request ID、跨机器锁或完整事务保证。中断后的首次重跑只恢复前一天，不继续生成下一天。
- run manifest 和模型用量记录；
- 更完整的 proposal/review/guidance 命令（目前仅 note 提案与批准可用）；
- 自动调度与 Git 远端推送；
- 正式 approved Seed 的人工确认。
