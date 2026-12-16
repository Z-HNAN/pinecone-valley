# 松果谷引擎与独立世界

引擎只维护代码、Seed、网站模板和离线检查。通过测试后给同一提交打 vX.Y.Z 标签。世界仓库的 engine.lock 同时记录版本和完整 SHA。新版本先在世界副本上验证，再由维护者合并升级。保留旧标签，遇到结构升级需先备份和验证迁移。

## 在 Node 24 下试跑

```bash
npm ci --ignore-scripts
npm run typecheck
npm test
npm run regression
bash cloud/live-smoke.sh
npm run simulate -- --seed pinecone-starter-v2 --days 30
npm run simulate -- --from-world /path/to/world-repo --ref HEAD --days 3
```

ref 可指定任意本地可解析的完整世界提交。仅使用已提交文件。试跑强制 mock，固定天气随机源，逐日校验快照与报告，输出事件统计后清理临时仓库。只测试 runDay，不模拟等待时间和人工审批。审阅、熔断、补图和发布由 live-smoke 使用临时远端测试。可在两个引擎版本上对同一提交分别运行并比较输出。

## 世界部署

以 [独立世界](https://github.com/Z-HNAN/pinecone-valley-world) 的 .github、engine.lock、world.config.json、AGENTS.md 及补画检查脚本为模板。新世界用下方 init 在外部目录初始化一次，提交 runs/automation.json 和部署文件，推到独立仓库 main。已有世界禁止重新 init。将世界 Pages 来源设为 gh-pages 分支根目录，并用首次站点构建产物初始化该分支，在世界仓库设置 DEEPSEEK_API_KEY。确认旧调度已停、离线检查通过后启用新调度。不要同时启用 R2 或本机定时任务。

```bash
node scripts/cloud.ts --action init --seed pinecone-starter-v2 --world sample --data-root /tmp/new-town
npm run site:build -- --world sample --data-root /tmp/new-town --output /tmp/new-town/dist
```

构建要求输出目录不存在。产物仅含模板、公开城镇数据、头像、日报和对应日期的 PNG。缺图不阻塞文字发布。Codex 应用户请求在世界仓库补图。网站通过相对路径读取图片，无需额外分支。世界 main 上的每次成功写回都保留父提交，历史 checkpoints 可留作只读归档。恢复时以完整 main 提交为准。
