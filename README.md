# 松果谷引擎 · Pinecone Valley

**[引擎主页](https://z-hnan.github.io/pinecone-valley/)** · [运行原理](https://z-hnan.github.io/pinecone-valley/#how) · [运行指南](https://z-hnan.github.io/pinecone-valley/#run) · [松果谷宇宙](https://z-hnan.github.io/pinecone-valley/#universe) · [进入春日小镇 ↗](https://z-hnan.github.io/pinecone-valley-world/)

[云端部署](docs/CLOUD.md) · [世界数据架构](docs/WORLD_DATA_ARCHITECTURE.md) · Node.js 24

松果谷由固定 Workflow 推进：代码维护事实和提交顺序，模型只生成居民计划、每日事件与日报。代码仓库不再保存活跃世界；每个 World 在外部 data root 中拥有自己的世界观、状态、视觉素材和运行产物。

## 从这里开始

每天只发生一件小事。小狐、莉娜和奥托从河边、面包店和风铃广场出发。模型写生活细节，代码决定哪些变化能进入世界。

- [社区节历与短故事](docs/COMMUNITY_STORIES.md) · 四季各有一个社区节日，居民也可以临时相约或用两三天完成一件小事。
- [上次跑到了哪里](docs/PREVIEW_TO_MAIN_MERGE.md) · 40 天试运行留下 40 件正式事件和三处新地点，已停机归档。每日插画有交接稿，尚未出图。
- [云端运行与审阅](docs/CLOUD.md) · 每个世界锁定引擎版本，自行调度和发布 Pages。人工审阅超时后优先选择居民兴趣。
- [世界数据架构](docs/WORLD_DATA_ARCHITECTURE.md) · 当前实现以此为准。[实验记录](docs/experiments/) 保留 V2、V3 和人物声线的探索。

公开版从干净快照起步。文档提到的旧提交和标签仅在原开发库中可查，包括第 109 天的 `archive/legacy-day-109`。公开库不含运行世界和密钥。

使用 Node.js 24 和 Git 即可离线验证，无需模型密钥。

```bash
npm ci
npm run typecheck
npm test
npm run regression
```

## 数据边界

```text
本仓库                         外部 data root（每个 World 独立 Git）
├── src/                       └── worlds/
├── scripts/                       └── <world-id>/
├── seeds/                           ├── .git/
│   ├── pinecone-starter-v1/         ├── manifest.json
│   └── pinecone-starter-v2/         ├── lore/world.md
├── tests / fixtures                 ├── state/world.json
└── docs/                            ├── assets/illustration/
                                     ├── proposals/
                                     ├── reports/
                                     ├── snapshots/
                                     └── runs/
```

- Seed 是可重复使用的第 0 天内容包，包含世界观、初始状态和视觉素材。
- `world:init` 将 Seed 完整复制成独立 World；之后修改 Seed 不会影响已有 World。
- 每个命令必须指定 `--world`，并通过 `--data-root` 或 `PINECONE_DATA_ROOT` 定位外部仓库。
- World 的 `state/world.json` 是当前动态事实来源；日报不反向更新事实。
- `assets/illustration` 属于具体 World，可以在以后加入新居民或地点素材。

详见 [世界数据架构](docs/WORLD_DATA_ARCHITECTURE.md)。

## 当前 Seed

`seeds/pinecone-starter-v1` 明确标记为 `provisional`，尚不是用户确认的正式开镇版本。它只包含最早的：

- 居民：小狐、莉娜、奥托；
- 地点：河边、面包店、风铃广场；
- 稳定世界观、插画画风、三位居民参考图和三个地点视觉资料；
- 第 0 天、空 history、空关系、`note: null`。

`pinecone-starter-v2` 也是 `provisional`，用于 V3 生活侧面实验；它保留同样的三人三地，放宽了职业和固定道具描述。两个 Seed 都不是正式批准版本。

## 初始化外部世界

先准备一个项目外目录；不需要在 data root 手工执行 `git init`：

```bash
mkdir -p /path/to/pinecone-valley-worlds
export PINECONE_DATA_ROOT=/path/to/pinecone-valley-worlds
```

从 Seed 创建世界：

```bash
npm run world:init -- --seed pinecone-starter-v1 --world preview-town
npm run status -- --world preview-town
npm run status -- --world preview-town --json
```

`world:init` 会为该 World 建立自己的 Git 仓库并提交第 0 天。已有目标会被拒绝，不会覆盖。也可以每次显式传入：

```bash
npm run status -- --data-root /path/to/pinecone-valley-worlds --world preview-town
```

`status` 同时显示当前 Git 检查点和是否有待审阅改动。

旧版已存在、但还没有 `.git` 的 World 可以显式接管：

```bash
npm run world:git-init -- --data-root /path/to/pinecone-valley-worlds --world preview-town
```

它以当前完整状态为首个检查点，不会重建过去每一天的 Git 提交。

需要只读诊断某个世界时，运行 `npm run doctor -- --data-root <path> --world <id>`；独立部署目录内可直接运行 `./doctor.sh`。检查会列出状态或素材缺口和建议，不修改世界。

## 独立部署一个世界

本地调试仍使用上面的 `world:init` 和显式 `--data-root`。需要脱离当前代码仓库和分支、让世界自行定时运行时，执行一次部署命令，传入 Seed、密钥文件和**新世界的部署目录**三个参数：

```bash
npm run world:deploy -- \
  --seed pinecone-starter-v2 \
  --secrets-file /secure/deepseek.env \
  --world /srv/pinecone/town-a
```

部署目录的末段即 World ID（例中为 `town-a`，只允许小写字母、数字和单个连字符）。目录必须尚不存在；命令先在同级临时目录准备，再整体移入，不覆盖现有世界。当前 Seed 仍是 provisional，部署它不表示正式开镇已经获批。

```text
town-a/
├── app/                         # 当前 Workflow 代码和所选 Seed 的独立副本
├── private/deepseek.env         # 密钥副本，权限 600，不进入 Git
├── deployment.json              # Seed digest 与代码来源，不含密钥
└── data/worlds/town-a/          # 独立 World Git 仓库
    ├── run.sh                   # 定时器入口
    ├── note.sh                  # 人或 Agent 的 Note 审阅入口
    ├── note-agent.sh            # 仅在 Note 关卡启动 Codex 审阅
    ├── doctor.sh                # 只读检查世界与素材
    ├── OPERATIONS.md            # 该世界的操作说明
    ├── runs/automation.json     # 运行时钟与关卡状态
    └── state/  lore/  assets/  reports/  snapshots/  proposals/ ...
```

部署后的世界仍需本机 Node.js 24、Git、可访问的 DeepSeek API 和外部定时器，但不再依赖原代码仓库。`app/` 是部署时固定的代码快照；原仓库切分支或改 Seed 都不会改变已部署世界。升级代码须显式维护，不能直接覆盖世界数据。更换密钥也须单独替换 `private/deepseek.env`；源文件不会被修改或持续同步。

在 `data/worlds/town-a/run.sh` 开头配置 `RUN_EVERY_HOURS=1`、`NOTE_AFTER_WORLD_DAYS=10` 和 `MAX_WORLD_DAYS=40`。外部定时器建议每 5 分钟唤醒脚本检查一次；脚本只依据 `runs/automation.json` 的**上次成功推进时间**判断是否已满一小时，不累计定时器调用次数。第 40 天完成后进入 `completed` 状态，不再推进，也不再生成 Note。这样不会因整点启动的几秒误差跳过一整个小时；实际推进可能比满一小时晚最多约 5 分钟。一次到点最多生成一个世界日，错过的小时不会批量补跑。首次调用立即运行第一天。例如 cron 条目可写成（使用实际绝对路径）：

```cron
*/5 * * * * /srv/pinecone/town-a/data/worlds/town-a/run.sh >> /srv/pinecone/town-a/scheduler.log 2>&1
*/10 * * * * /srv/pinecone/town-a/data/worlds/town-a/note-agent.sh >> /srv/pinecone/town-a/note-agent.log 2>&1
```

部署命令不会自行安装系统定时任务或立即调用 DeepSeek；请先确认路径、密钥和 Seed，再启用定时器。若生成失败，成功时间与世界日不增加；若写入途中中断，下一次先核对运行日志、快照与世界日，恢复或拒绝继续，绝不盲目再生成同一天。当前锁只保护单机的同一 World，不支持多机并行调度。

每推进 10 个世界日，`run.sh` 生成三条 Note 候选并暂停。进入该世界目录后运行 `./note.sh` 可交互查看和选择；Agent 可非交互执行 `./note.sh status`、`./note.sh approve 1`（可选 1–3）、`./note.sh skip` 或 `./note.sh retry`。`skip` 从当前世界日开始再等 10 天；`retry` 保持暂停并重新生成候选，旧候选留档。接受后不会马上推进；下一次到点时才恢复，Note 按既有 Workflow 逐日融入。若候选生成失败，世界保持暂停，可修复原因后重试。`note-agent.sh` 只在等待 Note 时启动已登录的 Codex CLI 审阅候选；`doctor.sh` 只读检查状态、素材和缺失的每日插画说明。

采纳新地点时自动从 Note 描述建立 `assets/illustration/locations/<id>/profile.md`，可由 Agent 进一步润色。新居民在采纳前必须由可生图 Agent 准备 PNG 参考图，使用 `./note.sh approve N --ref-image <png>` 复制到 `assets/illustration/characters/<id>/ref.png`，并自动建立人物 `profile.md`；不会使用 DeepSeek 生图。既有素材不会被覆盖。兴趣 Note 不增加素材。若没有图，世界继续停在 Note 审阅阶段，不会留下“已采纳但插画缺图”的状态。

需要暂停定时器后手动连续推进时，可逐次运行 `./run.sh --force`。它只跳过真实时间间隔，每次仍最多推进一天、更新自动化状态，并保留 Note 关卡；不要直接用底层 `npm run day` 绕过自动化状态。

## 推进与只读命令

```bash
npm run day -- --world preview-town
npm run analyze -- --world preview-town
npm run suggest-note-prompt -- --world preview-town
npm run note:propose -- --world preview-town
npm run note:approve -- --world preview-town --index 0
npm run art-prompt -- --world preview-town
npm run art-prompt -- --world preview-town --report reports/day-003.md
```

`day` 会在所选 World 中依次写入：

- `reports/day-NNN.md`
- `snapshots/day-NNN.json`
- `state/world.json`

`note:propose` 在真实模型模式下生成三条候选，并存到所选 World 的 `proposals/day-NNN.json`；请先人工阅读，再用 `note:approve --index 0|1|2` 只批准一条。批准文件不改写当日状态或快照；下一次 `day` 才载入该 note，目标日正式加入状态。已有 pending note 时不能再提案或批准。`suggest-note-prompt` 仍只是打印提示词，不会写入提案。

运行前如果 World 有未提交改动，`day` 会先自动提交全部非忽略文件作为检查点，再生成下一天；新一天生成后**不自动提交**。因此下一次运行 `day` 就表示接受前一次结果。想重生成不满意的一天，必须先在该 World 内回退 `state/world.json`，并处理当天新建、仍未跟踪的 report 和 snapshot；单独 `git restore` 或 `git reset` 不会删除未跟踪文件。不要在整个 data root 上运行清理命令。

目前有单 World 锁和中断写入日志恢复；三份产物仍非完整事务，也没有幂等 request ID 或跨机器锁。意外终止可能留下空锁，须确认进程已退出后才可人工清除。正式自动调度前还需继续完善。

## 安全验证

```bash
npm test
npm run typecheck
npm run regression
```

- 默认测试会递归发现所有 `src/**/*.test.ts`。
- `regression` 强制使用 mock，在系统临时目录从 Seed 初始化并确定性推进 10 天，结束后删除临时世界。
- 普通测试和 regression 不读取或修改外部正式 World，也不访问网络。

## 模型配置

默认 `LLM_MODE=mock`。真实模式配置放在 `.env`，密钥单独放入权限为 `600` 的 `.secrets/deepseek.env`：

```text
LLM_MODE=real
LLM_MODEL=deepseek-flash
DEEPSEEK_BASE_URL=https://api.deepseek.com
```

```bash
mkdir -p .secrets && chmod 700 .secrets
printf 'DEEPSEEK_API_KEY=%s\n' 'your-api-key' > .secrets/deepseek.env
chmod 600 .secrets/deepseek.env
```

环境变量优先级为 shell、密钥文件、`.env`。当前网关模型 ID 为 `deepseek-flash` 和 `deepseek-v4-pro`。真实调用会产生费用，只有明确选择 real 模式时才使用。

## 世界内容与插画素材

事实和视觉资料分开保存：

- `state/world.json`：居民身份、职业、性格、兴趣、地点事实及历史；
- `assets/illustration/characters/<id>/profile.md`：外观描述；
- `assets/illustration/characters/<id>/ref.png`：人物参考图；
- `assets/illustration/locations/<id>/profile.md`：地点视觉描述；
- `assets/illustration/style.md`：全局画风。

新增居民没有参考图时不阻止文字世界运行，但插画命令会明确报告素材缺失。
