# Script Studio 双宿主插件契约

状态：Baseline v2  
日期：2026-09-03

## 1. 目标

Script Studio 同时提供 Codex plugin 与 DeepSeek Harness plugin。两种插件是同一产品的宿主适配器，不是两套业务实现。领域规则、应用用例、API DTO、权限、工作流和云端数据服务必须共享。

```text
Codex Plugin ---------┐
                      ├-> Script Studio API -> Application -> Domain
DeepSeek Harness Bundle┘
```

宿主差异只能存在于认证引导、工具注册、交互表面、模型调用代理、事件桥接和安装生命周期。

## 2. 已核验接口基线

### Codex

2026-09-03 在本机 `codex-cli 0.150.1` 核验：

- `codex plugin add <plugin>@<marketplace>` 从已配置 marketplace snapshot 安装；
- 插件要求 `.codex-plugin/plugin.json`；
- manifest 可声明 `skills`、`apps` 和 `mcpServers`；
- 插件目录可包含 `skills/`、`.app.json`、`.mcp.json`、`agents/`、`commands/`、`hooks.json` 和 assets；
- `.mcp.json` 可启动插件内 MCP server。

每次升级 Codex 支持范围前必须重新核验真实 CLI、manifest 和示例，不能根据本规范猜测未来字段。

### DeepSeek Harness

当前锁定 Harness `0.1.0-rc.7`：

- Bundle 由 package `dsh.bundle.patch` 安装；
- Host 通过 Cordis service、公开 WebServer、Tools、LLM、Credentials 等接口接入；
- Client 通过公开 Slot/Overlay 接入；
- 不修改官方安装、`node_modules`、构建产物或 DOM。

## 3. 共享宿主能力端口

核心应用只依赖以下端口：

```text
HostIdentityPort       当前宿主、版本和实例 ID
AuthSessionPort        登录、刷新、登出和当前用户
ToolRegistrationPort   注册 Script Studio 工具
InteractionPort        问题、审批、通知和进度
ModelGatewayPort       可选的宿主模型调用能力
EventStreamPort        订阅项目、工作流和协作事件
SecureSecretPort       宿主安全凭据引用，不返回原始密钥
TelemetryPort          脱敏运行指标
```

端口只表达能力，不暴露 Codex 或 Harness 类型。核心代码禁止出现 `if (host === 'codex')` 或 `if (host === 'dsh')` 业务分支。

## 4. 模型执行模式

团队持久工作流默认由云端 Model Worker 执行，不能依赖某个成员的 Codex/DSH 进程持续在线。

宿主模型仅用于明确的交互式执行：

1. 插件向 API 申请 generation lease；
2. API 冻结 Project/Episode revision、Prompt、Bible、Selection Snapshot 和权限；
3. 插件通过宿主 ModelGateway 执行；
4. 插件携带 lease、idempotency key、输出 hash 和 usage 提交候选结果；
5. API 复检 lease、权限、revision 和取消状态后保存 Draft/Artifact；
6. 宿主结果不能直接批准或写入 Canon。

插件断线、lease 过期或结果迟到时，服务端拒绝提交但保留可诊断事件。云端和宿主模型执行必须产生同一种 ModelRun 与来源审计。

## 5. Codex Plugin 形态

建议目录：

```text
plugins/codex-script-studio/
├── .codex-plugin/plugin.json
├── .mcp.json
├── .app.json                 # 仅在目标 Codex App 接口核验后启用
├── skills/
├── agents/
├── commands/
├── assets/
└── mcp/
```

职责：

- 通过 marketplace 安装和升级；
- Skills/Agents 提供剧本开发工作流路由；
- MCP server 将 Script Studio API 映射为窄工具和资源；
- App 表面只负责交互，不承载领域状态；
- 使用 OAuth/OIDC 设备流或宿主支持的认证引导取得短期会话；
- 不读写 DSH profile、SQLite 或用户仓库正文；
- 不把云端访问令牌写入 Skill、Prompt、日志或项目文件。

首个切片采用 Skills + MCP。Codex App、Hooks 和 Commands 只有在对应接口通过官方样例 composition 后才进入发布包。

## 6. DeepSeek Harness Plugin 形态

建议目录：

```text
plugins/dsh-script-studio/
├── package.json
├── cordis.patch.yml
└── src/dsh-adapter/
    ├── host.ts
    ├── client.tsx
    ├── auth.ts
    ├── model.ts
    └── events.ts
```

职责：

- 通过官方 `dsh plugin` 安装；
- 通过公开 Host service 调用 Script Studio API；
- 通过公开 Client Slot 提供完整工作台；
- 将 Harness 模型、审批和凭据能力映射到共享宿主端口；
- 不在适配层复制 Team/IP/Project/Season/Episode 规则；
- 不直接连接云数据库或对象存储。

## 7. API 与能力协商

插件启动时执行：

1. 校验插件版本和 API contract version；
2. 获取服务端 capabilities；
3. 建立用户会话与 Team scope；
4. 注册宿主支持的工具/表面；
5. 订阅授权范围内的事件；
6. 运行 `script_studio_doctor`。

能力协商至少包括：

- `apiVersion`；
- `realtimeCollaboration`；
- `offlineDrafts`；
- `hostModelGateway`；
- `interactiveAppSurface`；
- `supportedExportFormats`。

不支持的能力必须隐藏并给出可诊断原因，不能由插件本地伪造成功。

### Stage 2 Contract v1

首个共享 Host Contract 冻结为 `1.0.0`，与产品版本和未来 HTTP 路由版本分离。major 不一致直接拒绝；minor/patch 通过 capability 协商降级。

首切片能力：

- `hierarchyRead: true`；
- `commandCreateSeason: true`；
- `authSession: false`；
- `eventStream: false`；
- `hostModelGateway: false`；
- `interactiveAppSurface: false`；
- `telemetry: false`。

首切片只使用内存 DevHostApi，支持 `capabilities / get-project-hierarchy / create-season`。Codex/DSH 两个 TypeScript adapter 运行同一个 parity contract，除 HostIdentity 外，对相同 actor/request 返回相同 result、error code、revision 和 idempotency replay。Stage 2 已通过真实 Codex manifest/MCP 进程、DSH Bundle 生命周期、Client Slot、工具注册和 exact-tarball 安装验收。

### Stage 2 Composition v1

Stage 2 的可验证组合边界固定为同一个 `/api/script-studio/v1/host` 请求信封：

- Codex plugin 使用 `.codex-plugin/plugin.json`、`skills/` 和 `.mcp.json`；MCP server 通过标准 stdio JSON-RPC 暴露 `script_studio_capabilities`、`script_studio_get_project_hierarchy` 和 `script_studio_create_season`，三者只调用共享 `ScriptStudioHostApiPort`；
- DSH Bundle 使用 `cordis.patch.yml` 插入包，Host 通过公开 `ctx.webServer.register()` 和 `ctx.tools.register(defineTool())` 暴露同一组能力，Client 通过公开 `ctx.slots.register()` 提供入口和工作台；
- 本地组合使用确定性的内存 DevHostApi fixture，默认 actor 仅用于开发验证。它不是认证、Team 会话或持久化实现；所有真实授权、云数据和身份能力留到 Stage 3；
- `HostResponseEnvelope` 是两个宿主唯一的业务结果边界。适配器只能填充 `HostIdentity`，不得复制 Team/IP/Project/Season/Episode 规则，不得连接数据库或对象存储；
- MCP/DSH 工具的错误必须保留稳定 `ApiError.code`，不得以中文错误文本作为业务判定依据。插件卸载只移除入口、工具和 Bundle 组合，不删除共享数据。

### Stage 2 非阻塞开发抽屉

DSH 仍注册 `sidebar.footer.action` 与 `shell.overlay`。入口可连续开关；可见抽屉接收自身的指针，外层透传。抽屉使用命名的非模态 dialog，关闭按钮和抽屉内的 Escape 收回面板，焦点离开抽屉后由宿主继续接收键盘输入。视觉退场开始时即停止命中、聚焦和无障碍导航。宿主 DOM、滚动和焦点循环由宿主掌控。

打开先读取 capabilities，并在支持时读取层级。重开保留上次确认的内容与未提交标题，后台刷新完成后恢复当前可用操作。面板注明“本地示例”和重启影响。项目不可写时隐藏创建控件。可写剧集可一步添加下一季和首集，自定义标题按需展开。写入与回读独立反馈，已确认成功可直接按响应更新面板；无法确认时重放冻结的原请求，版本冲突先同步层级再接受新操作。UI 文案集中在 locale 字典，开发身份与项目 ID 限于适配器。

Codex 与 DSH 对话工具可直接读取本地示例、按可选标题添加下一季与首集。适配器自动补全当前项目、修订与本次操作的请求标识，并保留原来的完整显式调用形式。工具根据真实 Host 回执报告结果。两个宿主进程各自拥有本地示例的生命周期。

内存开发 API 按独立的 Team、Project 和操作键分量定位状态。重放须匹配首次确认的命令内容与 request hash，任何调用方都不能借重复键将另一份请求显示为成功。双宿主保持 Host Contract v1 的原有请求与响应结构。

## 8. 发布与兼容

- Core/API 使用语义化 contract version；
- Codex 与 DSH 插件可独立发版，但声明支持的 API version 范围；
- 两宿主必须运行同一 contract test suite；
- 每个插件各自执行安装、升级、认证、工具调用、事件恢复和卸载测试；
- 任一宿主不得修改 Core DTO 来满足自己的 UI；差异由适配器转换；
- 目标产品不保留 `novel-studio` 包名、工具名、API 前缀或 UI 文案。
- 本地开发预览可通过独立的 `script-studio-v*` 标记从 GitHub Release 分发 DSH 适配器。必须将可下载包标为 prerelease，并注明内存示例、重启重置及固定的 Harness 兼容版本。正式服务和 Codex/DSH 生产插件仍按各自阶段验收。预览从同一干净提交构建，跨平台安装同一精确包，并校验 SHA-256、构建来源和实际发布附件。
