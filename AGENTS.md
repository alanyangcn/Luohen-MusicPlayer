# AGENTS.md — Luohen MusicPlayer 开发与协作规范

本文件定义了 **Luohen MusicPlayer** 的架构边界、技术栈约定与编码规范，供开发者和 AI 编程助手共同遵循。

## 1. 项目概览与核心技术栈

- **应用形态**：跨平台桌面端本地音乐播放器（优先支持 macOS / Windows，兼顾 Linux）
- **桌面框架**：**Tauri 2**
- **前端栈**：**React 19** + **TypeScript (strict)** + **Vite** + **Tailwind CSS v4** + **Zustand**
- **包管理器**：统一使用 **`pnpm`**（禁止混用 `npm` / `yarn` 产生冲突 lockfile）
- **后端栈 (Rust)**：
  - 音频元数据解析：`lofty`（支持 MP3 / FLAC / M4A / OGG / WAV / ALAC）
  - 本地数据库：`rusqlite`（bundled SQLite，用于曲库索引、歌单、播放历史、搜索缓存）
  - 音频引擎：MVP 阶段支持前端 Web Audio API / Tauri Asset Protocol 播放，进阶阶段接入 Rust 原生解码播放（`symphonia` + `rodio`/`cpal`）以支持无损、无缝播放（Gapless）和音频设备选择
  - 目录扫描：`walkdir` + 异步任务与进度事件推送（Tauri Events）

## 2. 目录结构约定

```text
Luohen-MusicPlayer/
├── src/                      # 前端源码
│   ├── app/                  # 应用入口、布局骨架与全局 Provider
│   ├── components/           # 无业务逻辑的通用 UI 组件
│   ├── features/             # 按业务域划分的模块
│   │   ├── library/          # 曲库浏览、搜索、排序、专辑/歌手视图
│   │   ├── player/           # 播放控制栏、进度条、音量、队列抽屉
│   │   ├── playlist/         # 歌单管理（新建/重命名/排序/增删曲目）
│   │   ├── lyrics/           # 歌词解析、同步滚动、沉浸式播放页
│   │   └── settings/         # 曲库目录设置、快捷键、主题与音频配置
│   ├── stores/               # Zustand 全局状态（playerStore、libraryStore 等）
│   ├── hooks/                # 通用自定义 Hooks
│   ├── lib/                  # Tauri IPC 调用封装（tauri.ts）与纯工具函数
│   ├── types/                # 与 Rust DTO 严格对齐的 TypeScript 类型
│   └── styles/               # 全局样式与设计 Token
├── src-tauri/                # Rust 后端（Tauri 2）
│   ├── src/
│   │   ├── commands/         # #[tauri::command] 入口层（薄封装，不含重业务逻辑）
│   │   ├── audio/            # 音频解码、播放状态机与设备管理
│   │   ├── scanner/          # 目录扫描、增量更新与文件监听
│   │   ├── metadata/         # 标签读取、内嵌封面缓存与 .lrc 歌词读取
│   │   ├── db/               # SQLite Schema、迁移与 CRUD 查询
│   │   └── models/           # Serialize / Deserialize 结构体（与 src/types 对齐）
│   ├── capabilities/         # Tauri 2 最小权限配置
│   └── icons/                # 应用图标
└── docs/                     # 架构文档与开发计划
```

## 3. 前后端边界与 IPC 规范

1. **单一职责原则**：
   - 前端只负责 UI 渲染、交互状态、播放视图与触发指令，**不直接拼装底层文件 IO 逻辑**。
   - 所有本地文件系统访问、元数据解析、SQLite 读写必须经过 `src-tauri/src/commands/` 暴露的 Tauri Commands。
2. **IPC 封装**：
   - 前端禁止在组件中散落裸写 `invoke("...")`，所有后端调用统一收口到 `src/lib/ipc.ts`（或按领域拆分在 `src/lib/ipc/`），并附带完整 TypeScript 入参与返回值类型。
3. **错误处理**：
   - Rust 侧统一定义可序列化的 `AppError` 枚举（实现 `serde::Serialize`），禁止在 Command 中使用 `.unwrap()` / `.expect()` 导致主进程 panic。
   - 前端对 IPC 错误进行统一捕获，并用非阻塞 Toast 提示用户。
4. **耗时任务与事件流**：
   - 目录扫描、批量封面提取等耗时操作必须在 Rust 后台线程/异步任务执行，通过 Tauri `emit` 推送进度事件，绝不阻塞主线程或 UI 渲染。

## 4. 代码与质量规范

- **TypeScript**：开启 `strict: true`，禁止使用 `any`（必要时用 `unknown` + 类型守卫）。
- **状态管理**：播放器的核心状态（当前曲目、队列、播放模式、进度、音量）集中在 `src/stores/playerStore.ts`，避免 props 层层透传。
- **性能要求**：
  - 曲库列表超过 200 首时必须使用虚拟列表（如 `@tanstack/react-virtual`），保持 60fps 滚动。
  - 封面图在 Rust 侧按 hash 提取并缓存到本地缓存目录，前端通过 Tauri `convertFileSrc` 懒加载，避免把 Base64 大图直接塞进 JSON IPC。
- **Rust 规范**：提交前保持 `cargo check` / `cargo clippy` 零警告，格式化遵循 `rustfmt`。
- **前端校验**：修改后执行 `pnpm typecheck` 与 `pnpm build`（或在开发期确认 Vite 编译无报错）。

## 5. 开发工作流约定

- 严格按照 `docs/DEVELOPMENT_PLAN.md` 的阶段顺序推进，每个 Phase 完成后补充验证步骤并更新进度。
- 涉及破坏性数据库 Schema 变更时，必须提供向前兼容的 SQLite 迁移脚本。
- 新增 Tauri 插件或文件访问权限时，同步审查 `src-tauri/capabilities/`，遵循最小权限原则。
- **自动预览交付**：每次完成界面、图标或功能改动并重新构建 `.app` 后，自动关闭旧实例，并在项目根目录执行 `open "./src-tauri/target/release/bundle/macos/Luohen MusicPlayer.app"` 拉起最新版应用，无需用户手动执行命令。
