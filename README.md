# `hub-console` — Decoupled Frontend Control Console

完全前后端分离的 **React 19 + TypeScript + Vite 6 + Tailwind CSS v4** 云端沙箱管理控制台，零 Node BFF，生产镜像为纯静态 Nginx Alpine，直接通过 REST/CORS（或 Nginx 同源反代）对接独立 Rust 控制面 [`hub-server`](https://github.com/Xeonice/hub-server)。

## 核心特性

- **成熟克制的双主题设计**：默认 **石墨深色（Graphite Dark）**，支持一键切换 **极简浅色（Crisp Light）**（持久化至 `localStorage`，首屏无闪烁）。
- **4 项精简运维视图**：
  - **总览**：运行中沙箱配额、OpenKruise WarmPool 实时暖池水位与认领延迟、模型网关出口、活跃沙箱与实时调度动态流。
  - **沙箱实例**：支持 `busy_fork` / `dedicated` / `reuse_workspace` 双轨启动、统一 `28px` 分段行操作组（进入 DSH / 快照 / 休眠 / 唤醒 / 50ms 冷历史 / 二次确认销毁）。
  - **模型网关**：实时展示独立 Agent Gateway 可用模型池、一键热同步到运行中沙箱，内置可折叠 Hub `AES-256-GCM` 兜底 Vault。
  - **存储与接入**：S3 / RustFS / OSS 工作区持久化快照管理、云端脱敏 `cordis.yml` 编辑器弹窗、DSH 客户端插件一键安装命令与 Hub 连接配置。

## 开发与生产构建

```bash
npm install
npm run typecheck
npm run dev      # 本地开发 (:3200，自动代理 /api 到 :3100)
npm run build    # TypeScript 严格校验 + Vite 静态构建到 dist/
docker build -t agent-platform/hub-console:latest .  # 纯 Nginx 静态镜像
```

## License

This project is licensed under the **GNU General Public License v3.0 (GPL-3.0)** — see the [LICENSE](./LICENSE) file for details.
