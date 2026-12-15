# 在云端照看松果谷

代码公开，运行记录私有。每次由 GitHub Actions 的临时 Linux 主机取出一个完整 World，运行 Node 24 和 Git，再写回 Cloudflare R2。关机不影响调度。原有 Git 检查点、日报、插画交接文件与快照格式均保留。先沿用这些文件接口，可以避免在 Worker 中重写 Git 和文件系统逻辑。当前没有部署任何云资源。

## 如何开镇

1. 先确认开镇设定。两个 Seed 都仍为 provisional。为新世界选一个短 ID，如 `pine-garden`，不要指向旧归档。
2. 建一个专用的私有 [R2 存储桶](https://developers.cloudflare.com/r2/examples/aws/aws-cli/)，签发仅该桶读写的 S3 密钥。关闭公开访问，限制写入者。归档内有 Git 配置，只恢复可信来源。
3. 将本项目当前版本复制进独立的**私有** GitHub 仓库。可在临时目录用下列命令准备副本。复制前检查代码，限制可写分支和能手动运行任务的人员。仅复制已发布的版本，不导入原开发仓库的历史。

```bash
git clone https://github.com/Z-HNAN/pinecone-valley.git valley-runtime
cd valley-runtime
git remote rename origin upstream
cp cloud/world.yml .github/workflows/world.yml
git add .github/workflows/world.yml
git commit -m "Enable private world operations"
gh repo create valley-runtime --private --source=. --remote=origin --push
```

4. 在私有仓库 Settings → Secrets and variables → Actions 中填写配置。模型 ID 参见 [DeepSeek 模型列表](https://api-docs.deepseek.com/quick_start/pricing/)。

|类别|名称|用途|
|---|---|---|
|Secrets|R2_ACCOUNT_ID、R2_BUCKET|Cloudflare 账号 ID 与桶名，使用默认辖区端点|
|Secrets|R2_ACCESS_KEY_ID、R2_SECRET_ACCESS_KEY|R2 S3 凭据|
|Secrets|DEEPSEEK_API_KEY|文本生成，真实调用产生费用|
|Variables|WORLD_ID、SEED_ID|新世界 ID、确认后的种子目录名|
|Variables|LLM_MODEL|例如 deepseek-flash|
|Variables|ENABLED|只有 true 开启定时推进，手动操作独立可用|

5. 在 Actions → Pinecone Valley → Run workflow 选默认分支，执行 `init` 只创建第 0 天。用 `status` 核对。确认预算后手动 `tick` 验证第一天，最后打开 ENABLED。公开仓库只有离线 CI。模板限制为私有仓库默认分支。

## 平日与待办

[定时事件](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)每小时第 17 分钟检查，可能延迟。RUN_EVERY_HOURS 默认 24，成功启动两天生成的时间至少相隔这么久。每次最多推进一天，错过不补跑。NOTE_AFTER_WORLD_DAYS 默认 10，有未完成 Note 时推迟。MAX_WORLD_DAYS 默认 40，完成后停止推进，可关闭 ENABLED 节约运行分钟。以上数值均为正整数。

在最新一次**成功**运行的 Summary 查看状态，也可以手动运行 status。waiting_note 时阅读三条候选，复制 ticket，在 Run workflow 里填入并选动作。没有额外的消息推送。

- 1、2、3 采纳对应候选。新居民需先将参考 PNG 上传到同桶的 `refs/<WORLD_ID>/<ticket>-<编号>.png`，勾选 image。新地点和已有居民兴趣不勾选。
- skip 跳过。retry 付费重新生成候选，重新读取 ticket。候选生成失败时保留当天，允许 retry 或 skip。
- REVIEW_HOURS 默认 48，从关卡当天成功推进的启动时间算起，retry 不延期。无人处理时，REVIEW_POLICY 默认 skip。interest 取列表中首个已有居民兴趣，没有就跳过。hold 无限等待。自动策略不会引入新居民和地点。
- 决定保存在 runs/review-*.json。处理决定的这一轮只保存，下一次到期 tick 继续调用模型。日报在归档的 reports/，配图交接稿在 daily-illustrations/。

## 停机、备份与恢复

关闭 ENABLED 并等在途任务结束。用 R2 控制台下载 `worlds/<WORLD_ID>.tar.gz` 并独立备份。解包到外部 data root 的 worlds/ 下，用 README 中的 doctor 检查。恢复时保留现有对象副本，将确认过的完整归档放回原键，先 status 再手动 tick。密钥只在执行环境中提供。

模板使用单仓库并发组。R2 [条件写入](https://developers.cloudflare.com/r2/api/s3/api/)拒绝重复初始化或覆盖已变化的对象。冲突时先读 status，再按最新 ticket 处理。不要对同一世界并行部署多个调度器。失败的写回可能丢失刚生成的内容，重复请求也可能重复计费。连续失败请停用调度，检查私有日志、余额、模型、桶权限及 AWS CLI 的条件写入支持。每轮全量下载，有变更时整体替换，适合短周期的小世界。存储桶只保留当前对象，世界内 Git 无法替代异地备份。

离线验收使用 `bash cloud/smoke.sh`，在 Linux 临时目录模拟对象存储，覆盖初始化、防覆盖、打包恢复、候选生成失败与人工跳过。真实云验收需要私有环境和已确认的 Seed。
