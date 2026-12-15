# 松果谷 · 运行手册

[去小镇](https://z-hnan.github.io/pinecone-valley/) · [故事原稿](https://github.com/Z-HNAN/pinecone-valley/tree/stories) · [运行记录](https://github.com/Z-HNAN/pinecone-valley/actions/workflows/valley.yml)

当前世界 pinecone-spring 从第 0 天开始，使用 pinecone-starter-v2，保留其 provisional 标记。没有导入旧档。GitHub Actions 负责定时运行，网页由 GitHub Pages 提供。无需本机在线。[Cloudflare R2 模板](R2.md)仅供另行部署，不要用两套调度推进同一个世界。

## 什么时候更新

北京时间 00:07、06:07、12:07、18:07 计划各运行一次。每个六小时时段最多启动一轮，错过不补。GitHub [定时事件](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)可能延迟或跳过。等待审阅、记录决策或失败时不推进。不设第 40 天截止。

日常阅读从网页开始。每个世界日对应 reports/day-NNN.md，原文按字节复制到公开 stories 分支。程序拒绝自动覆盖已发布的不同原稿。原始世界、提案、完整快照和绘图任务保存在独立的私有库，仅管理员可读。

## 怎么处理待办

1. 每 10 个世界日检查一次，有未完成的 Note 时推迟。打开[私有收件箱](https://github.com/Z-HNAN/pinecone-valley-world/blob/main/runs/inbox.json)。首次定时运行成功后创建。waiting_note 时会列出候选和 ticket。
2. 在 [Valley](https://github.com/Z-HNAN/pinecone-valley/actions/workflows/valley.yml) 选择 Run workflow 和 main，填写 ticket，选择 1、2、3 或 skip。新居民需先把参考图上传至私有库 main 分支的 reviews/<ticket>-<编号>.png。不要把候选正文或凭据填入公开任务。
3. 不处理也可以。关卡当天开始生成后满 48 小时，下一次检查优先采纳首个已有居民兴趣，没有合适的就跳过。自动决策不会新建地点或居民。下一时段继续生成。提案生成失败会保留完成的故事，允许 skip 或超时跳过。
4. publish 只重新发布私有库已有产物。人工动作和网站部署不读取模型密钥，不运行付费生成。

## 怎么补画

打开[私有插画任务](https://github.com/Z-HNAN/pinecone-valley-world/tree/main/daily-illustrations)，对照同日 Markdown 及私有库 assets/illustration 下的画风和角色图补画。任务中的输出路径相对 World。将最终 PNG 原件放到公开 stories 分支的 art/day-NNN.png，编号和报告完全一致。无需改写原文。公开前检查画面和文件元数据。

执行下列命令可以只更新网站。下一个成功的 Valley 任务也会带上插画。画廊直接读取公开原图，页面部署包只包含图片索引、头像、日记和网页文件。

```bash
gh workflow run pages.yml -R Z-HNAN/pinecone-valley --ref main
```

## 日常维护

- 在公开库新克隆中从 main 建开发分支。用 Node 24 执行 npm ci、npm run typecheck、npm test、npm run regression 和 bash cloud/live-smoke.sh。后两项在临时目录验证，不读写运行世界。合入 main 后下一次定时任务采用新代码。数据结构变更要先在隔离副本验证兼容性。
- 原始开发库本地 main 与 preview 含未公开的历史。这里用 public-main 单独跟踪公开历史，禁止把原始分支或归档标签全量推到公开库。
- 私有库 main 是持久化副本，checkpoints 是 World 自身推进前的检查点。每轮在隔离的临时检出中还原二者，结束时原子推送这两个引用。切换公开程序分支不改变世界。不要在运行时手改私有状态。备份应镜像整个私有库，避免只保存上次检查点。
- 暂停时把公开仓库 Actions 变量 ENABLED 设为 false，并确认在途任务结束。恢复设为 true。只给可信维护者写权限。DEEPSEEK_API_KEY 属于 [Actions Secrets](https://docs.github.com/en/actions/concepts/security/secrets)，仅定时步骤使用。WORLD_SSH_KEY 对应仅授权该私有库写入的部署密钥。两个密钥均不在 Git 或网页中。
- 运行先在私有库 runs/heartbeat 记录时段和连续未完成次数。单次最多发出 24 个模型 HTTP 请求，含重试。请求数限制不等同于金额上限。连续 3 次未完成后不再调用模型。排查模型、余额和 Git 写权限后，保留时段编号，将第二个数字改为 0 提交到私有 main，等下一时段。请勿用重跑按钮补生成。
- 写回失败可能产生费用但没有日报。若私有库已保存，只有网站或公开发布失败，直接手动 publish。原文件锁和日志不能保证跨机器完全幂等。公开仓库长期没有活动时也要检查 GitHub 是否停用了定时任务。
