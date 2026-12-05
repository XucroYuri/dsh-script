# Script Studio DSH Adapter

这是 Script Studio Stage 2 的 DeepSeek Harness Bundle 适配器。Bundle 提供共享 Host Contract 的 HTTP 路由、三个 Host 工具，以及通过官方 Client Slot 注册的本地开发面板。

当前能力仅用于本地组合验证：读取固定开发夹具的 Team/IP/Project/Season/Episode 层级，并创建 Season 与第一集。它不声明云端权限、实时协作、Canon 推进或生产数据能力。卸载 Bundle 不会删除共享数据。

从侧边栏打开“剧本工作室”。桌面使用右侧抽屉，手机保留顶部宿主区域。打开后即可查看示例《潮汐尽头》，点击“添加第 2 季”会同时创建第一集。要命名季或首集，可展开“自定义标题”。关闭再打开会保留输入和阅读位置，抽屉内的 Escape 可返回入口。

示例保存在当前宿主进程的内存中，重启后重置。服务端确认写入后列表就地更新，断线重试会沿用同一次请求。本预览需要 Node.js 24 和 DeepSeek Harness 0.1.0-rc.7。

构建与验证：

```bash
pnpm --filter @script-studio/dsh-adapter build
pnpm --filter @script-studio/dsh-adapter check
pnpm --filter @script-studio/dsh-adapter test
pnpm --filter @script-studio/dsh-adapter test:composition
```
