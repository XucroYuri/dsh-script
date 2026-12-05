# Script Studio 插件安装与发布

## 当前状态

DeepSeek Harness 本地开发预览使用独立的 GitHub prerelease 渠道。正式发布需定义 Codex 插件、DeepSeek Harness 插件和 Script Studio 云 API 的兼容版本。

## 安装 DSH 本地示例

已在使用 DeepSeek Harness `0.1.0-rc.7`、Node.js 24 和 pnpm 时，运行下面的命令安装，然后重新打开该宿主的 Web 界面。

```sh
dsh plugin --profile web add https://github.com/XucroYuri/dsh-script/releases/download/script-studio-v0.1.1-preview.1/script-studio-dsh-adapter-0.1.1-preview.1.tgz
```

使用其他 Harness 版本时，可以在单独目录安装 rc.7 并为示例指定独立的 `DSH_HOME`。以下示例适用于 Bash。PowerShell 可用 `$env:DSH_HOME = Join-Path $PWD 'preview-home'` 指定同一目录。

```bash
npm install --prefix ./preview-tools --before=2026-08-18T00:00:00Z @deepseek-ai/dsh@0.1.0-rc.7
export DSH_HOME="$PWD/preview-home"
node ./preview-tools/node_modules/@deepseek-ai/dsh/lib/bin.js plugin --profile web add https://github.com/XucroYuri/dsh-script/releases/download/script-studio-v0.1.1-preview.1/script-studio-dsh-adapter-0.1.1-preview.1.tgz
node ./preview-tools/node_modules/@deepseek-ai/dsh/lib/bin.js --profile web
```

发布页附有精确 tarball、`SHA256SUMS` 和 `release-manifest.json`，可按下节复核。`v*` 标签对应历史 Novel Studio Bundle。[GitHub Releases](https://github.com/XucroYuri/dsh-script/releases)

从网页侧边栏打开「剧本工作室」即可浏览预置项目、创建一季及首集。所有示例数据保存在内存中，重启 Harness 后重置。云端存储、生产登录和团队协作处于开发阶段。移除预览的命令如下。

```bash
dsh plugin --profile web remove @script-studio/dsh-adapter
```

## 发布与复验 DSH 预览

1. 确认 `main` 的目标提交通过 `CI`，工作树干净，并从该提交创建与适配器版本完全匹配的标签。例如 `0.1.1-preview.1` 对应 `script-studio-v0.1.1-preview.1`。
2. 推送标签后查看 `Script Studio Preview` 工作流。它从干净提交打包一次，Linux、Windows、macOS 下载并验证同一 tarball，在隔离 Harness profile 中执行安装、组合、移除、复装。成功后 GitHub 为该 tarball 生成 provenance 并发布 prerelease。
3. 工作流从已发布的 GitHub Release 回下载三个附件，校验清单、SHA-256 和绑定该标签及提交的 provenance，并用下载的 `.tgz` 在隔离的 Harness rc.7 profile 中复装。同标签重跑会复验已有 prerelease。发布类型、提交、SHA-256 或任一附件不一致时，工作流报错并保留原发布。

下面使用已通过 `CI` 的 `origin/main` 提交发布预览。

```bash
git fetch origin main
tag=script-studio-v0.1.1-preview.1
commit=$(git rev-parse origin/main)
git tag -a "$tag" "$commit" -m 'Script Studio 0.1.1-preview.1 · 本地示例'
git push origin "refs/tags/$tag"
gh run list --workflow script-studio-preview.yml --commit "$commit"
```

工作流完成后，在该标签的 checkout 中复验实际附件。

```bash
tag=script-studio-v0.1.1-preview.1
commit=$(git rev-parse "refs/tags/$tag^{commit}")
artifact=script-studio-dsh-adapter-0.1.1-preview.1.tgz
gh release view "$tag" --json isDraft,isPrerelease,assets
gh release download "$tag" --pattern "$artifact" --pattern SHA256SUMS --pattern release-manifest.json --dir dist/preview-download
node plugins/dsh-script-studio/scripts/preview-package.mjs verify dist/preview-download
gh attestation verify "dist/preview-download/$artifact" --repo XucroYuri/dsh-script \
  --source-digest "$commit" --source-ref "refs/tags/$tag" \
  --signer-workflow XucroYuri/dsh-script/.github/workflows/script-studio-preview.yml
SCRIPT_STUDIO_INSTALL_SPEC="$PWD/dist/preview-download/$artifact" pnpm test:stage2:package-install
```

从发布标签对应的仓库 checkout 运行以上命令。`verify` 同时校验包版本、提交、文件名、大小及 SHA-256。也可以在下载目录运行 `sha256sum -c SHA256SUMS`（Linux）、`shasum -a 256 -c SHA256SUMS`（macOS）或用 `Get-FileHash -Algorithm SHA256`（PowerShell）对照 `SHA256SUMS`。本地安装 smoke 测试自动使用临时 profile，也可用 `SCRIPT_STUDIO_DSH_BIN` 指向兼容的 `@deepseek-ai/dsh/lib/bin.js`。

## Codex Plugin 分发目标

已在 `codex-cli 0.150.1` 验证：

```text
codex plugin list
codex plugin add <plugin>@<marketplace>
codex plugin remove <plugin>
```

目标插件通过 marketplace snapshot 分发，至少包含：

```text
.codex-plugin/plugin.json
skills/
.mcp.json
```

`.app.json`、Agents、Commands 和 Hooks 只有在目标 Codex 版本的官方接口与 composition 通过后才进入发布包。

Codex 发布门：

- manifest schema 校验；
- marketplace list/add/remove；
- Skills 路由与 MCP server 启动；
- OIDC 登录、Team 选择和登出；
- API contract、工具权限、事件重连；
- 插件移除不删除云端数据。

## DeepSeek Harness Plugin 分发目标

目标插件继续使用官方 Bundle 安装机制，但包名、工具名和界面全部使用 Script Studio 语义。所有 Harness 调用位于独立 DSH adapter。

DSH 发布门：

- 官方 profile 安装、升级和移除；
- Host service、Tools、Credentials 和 Client Slot composition；
- OIDC 登录、Team 选择和登出；
- API contract、工作流恢复和事件重连；
- exact package 在 Linux、Windows、macOS 验证；
- 插件移除不删除云端数据。

## 云服务前置

两个插件都依赖受支持的 Script Studio API。插件不能直连 PostgreSQL 或持有对象存储主密钥。

服务端部署至少包含：

- PostgreSQL 与 RLS migration；
- S3 兼容对象存储和签名 URL；
- OIDC/OAuth 2.1 配置；
- API、Realtime Gateway、Workers 和 outbox；
- TLS、备份、PITR、对象版本化和审计保留策略。

自托管和托管云的安装契约将在 Stage 3 冻结，不在当前文档中猜测环境变量或部署命令。

## 开发环境

当前历史实现仍可用于提取测试和领域能力：

```bash
pnpm install --frozen-lockfile
pnpm check
pnpm test
pnpm build
pnpm pack:audit
git diff --check
```

在 Stage 1 完成前，不应继续把新功能加入 `packages/bundle`。开发应先按[迁移与交付计划](spec/migration-plan.md)建立纯 Domain/Application/Contracts/Ports。

## 旧数据导入

旧 Novel Studio 数据不通过目标插件自动升级。正式 importer 将：

1. 以只读方式打开旧 SQLite 或快照；
2. 显示可导入 Project 和来源统计；
3. 由用户选择剧集或电影目标；
4. 将旧正文上传为 Source Asset；
5. 将结构和事实转换为待审核候选；
6. 保存 source ID、target ID 和 hash 以支持幂等重跑；
7. 不修改、移动或删除源数据库。
