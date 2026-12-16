# 松果谷 Code Agent 上下文

## 当前状态

`preview` 是后续开发线；本轮验证后的代码已合入 `main`。V2/V3 实验成果已合入。旧版第 109 天世界保存在提交 `28fcb07` 和标签 `archive/legacy-day-109`；不要恢复到活跃目录，也不要删除该标签。

代码仓库不保存活跃 World。根目录旧 `db/`、`lore/`、`art/` 已退出运行路径。40 天部署世界已归档到 `<archive-root>/pinecone-valley-live-20260927`，其定时器已撤掉、World Git 工作区干净；不要继续推进或改写此归档。归档目录带日期，内部 World ID 仍为 `pinecone-valley-live`，以保留历史引用。Seed 仍标记为 provisional；不要在代码仓库内创建世界，也不要把试验 World 当成此归档世界。

架构以 [docs/WORLD_DATA_ARCHITECTURE.md](docs/WORLD_DATA_ARCHITECTURE.md) 为准。历史分析见 `docs/PROJECT_ANALYSIS.md`，不能当成当前实现事实。

## 云端新镇

用户已选择从第 0 天重新开镇。pinecone-spring 使用 V2，不修改 Seed 标记。定时任务、插画、密钥与 Pages 均由世界仓库管理。引擎只运行离线 CI，版本发布使用不可移动的 vX.Y.Z 标签。不得用原开发库的历史覆盖公开 main。原开发库中只推送以 public-main 为基线的干净提交。审阅、停机和补图参见 [云端手册](docs/CLOUD.md)。离线验证另含 `bash cloud/live-smoke.sh`。不要手工调用生产模型测试。

## 产品定位

松果谷是持续演化的慢节奏 Living World。代码维护事实，大模型生成生活肌理；每日只推进一天并记录一件温暖、轻量、有生活感的小事。避免战争、死亡、阴谋、重大灾难、救世主叙事、强冲突和宏大主线。

## 数据边界

- 本仓库：Workflow、schema、Prompt、测试和 Seed 模板。
- `seeds/<seed-id>/`：第 0 天内容包，包含 lore、初始状态和插画素材。
- 外部 `<data-root>/worlds/<world-id>/`：独立运行世界及其全部内容与产物。
- 每个 World 自带独立 `.git/`；`world:init` 提交第 0 天，`day` 只在推进前提交上一轮未提交的改动，生成当天不提交。
- `state/world.json`：所选 World 的动态事实来源。
- `lore/world.md`：该 World 初始化时复制的稳定题材边界。
- `assets/illustration/`：该 World 的画风、角色参考图和地点视觉资料。
- `reports/`：读者文本，不反向更新事实。
- `snapshots/`：每日完整状态，用于追溯。

所有运行命令必须通过 `--world` 和 `--data-root`/`PINECONE_DATA_ROOT` 选择外部 World。Git 分支不代表世界，切分支不能用于隔离运行数据。

## 当前 provisional Seed

`seeds/pinecone-starter-v1` 只包含最早三位居民 `momo`、`lina`、`otto` 和三个地点 `riverside`、`bakery`、`windbell_square`。它还包含稳定 lore、插画画风、三位居民参考图和三个地点视觉资料。

`seeds/pinecone-starter-v2` 放宽了人物的非职业侧面与固定道具描述，仍是同样的三人三地。当前部署世界以此 Seed 初始化，但它并未改为 approved。

该 Seed 明确是 provisional。测试可以在临时目录初始化它；正式开镇前仍需用户确认，不能自行改成 approved。

## 每日 Workflow

`src/runner/runDay.ts` 当前流程：

```text
load selected world + its lore
→ preflight runtime validation
→ load approved note for this checkpoint, if present
→ advance time and weather
→ resident plans
→ daily event
→ apply event and due note
→ validate resulting world
→ report
→ save report, snapshot, world state
```

每个文件采用临时文件 rename，并有单 World 锁与中断写入日志恢复；三文件仍无完整事务或幂等 request ID，也没有跨机器锁。不要宣称已经完全解决并发或崩溃恢复。

## 核心不变量

- 一次成功推进一天，并向 history 追加一件正式事件。
- history 是事实；report 只是叙事表达。
- 事件引用的居民和地点必须存在；仅 arrival/overdue 可引用 note 即将加入的新实体。
- solo 恰好 1 位居民，pair 恰好 2 位，group 至少 3 位。
- 非 solo 事件让参与居民两两关系 `+1`。
- 同时最多一个 note，类型仅 new_resident、new_place、resident_interest。
- 每日模型不能自由创建居民、地点或兴趣。
- 视觉素材缺失不阻止文字世界推进，但插画命令应明确报错。
- Seed 更新不修改已创建 World；World 变化不自动回写 Seed。

## 安全命令

```bash
npm test
npm run typecheck
npm run regression
```

`regression` 只在临时目录运行确定性 mock 10 天，不调用网络，不保留世界。

需要外部 World 的命令：

```bash
npm run world:init -- --data-root <path> --seed pinecone-starter-v1 --world <id>
npm run world:git-init -- --data-root <path> --world <existing-id>
npm run status -- --data-root <path> --world <id>
npm run doctor -- --data-root <path> --world <id>
npm run day -- --data-root <path> --world <id>
npm run analyze -- --data-root <path> --world <id>
npm run suggest-note-prompt -- --data-root <path> --world <id>
npm run note:propose -- --data-root <path> --world <id>
npm run note:approve -- --data-root <path> --world <id> --index 0
npm run art-prompt -- --data-root <path> --world <id>
```

除非用户明确要求创建或推进真实 World，否则只使用测试临时目录。不要运行 real 模式作为普通验证。

独立部署使用 `npm run world:deploy -- --seed <seed-id> --secrets-file <file> --world <new-target-directory>`；它复制运行代码、Seed 和密钥到新部署目录，生成 World Git 内的 `run.sh`、`note.sh`、`note-agent.sh`、`doctor.sh`。运行脚本默认至少间隔 1 小时推进一天、每 10 个世界日进入 Note 审阅、第 40 天完成后停止。`note-agent.sh` 只在关卡等待时启动 Codex CLI 消费候选；`doctor.sh` 只读检查。部署命令不自动安装定时器或推进一天。详见 README 的「独立部署一个世界」。密钥只在部署目录 `private/`，绝不加入 Git。

## 代码地图

- `src/world/`：路径、manifest、运行时 schema、初始化和 bundle 加载。
- `src/runner/`：每日编排。
- `src/skills/`：现有 Workflow 步骤；后续可机械改名，当前不要为目录美化扩大改动。
- `src/llm/`：模型适配和 Prompt。
- `src/notes/`：note 阶段和历史派生。
- `src/art/`：基于所选 World 的日报、snapshot 和视觉素材构建插画 Prompt。
- `src/data/`：世界文件读取和写入。
- `scripts/`：CLI 薄入口。

修改数据结构时同步检查 Seed、runtime validator、Prompt、note、插画读取和测试 fixture。测试不得访问或覆盖外部正式 World。
