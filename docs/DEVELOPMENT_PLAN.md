# Luohen MusicPlayer 分阶段开发计划

本文档规划了 **Luohen MusicPlayer** 从零搭建到可发布桌面端的完整迭代路线。每个阶段都以**可运行、可验收**为交付标准。

---

## 总体架构决策

1. **前端框架**：采用 **React 19 + TypeScript + Vite + Tailwind CSS v4 + Zustand**。
2. **音频播放引擎**：采用 `HTMLAudioElement` + **Web Audio API**（10 段 `BiquadFilterNode` 均衡器 + `AnalyserNode` 实时频谱）+ **Media Session API**，配合 Tauri `asset` 协议直接播放本地音频文件。
3. **数据存储**：使用 `rusqlite`（bundled SQLite）存储在应用数据目录，封面图片按 SHA-256 去重缓存到应用缓存目录，避免数据库膨胀与 IPC 卡顿。

---

## Phase 1：工程脚手架与基础窗口骨架（已完成）

- [x] 初始化 `package.json`、Vite、React 19、TypeScript (`strict`)、Tailwind CSS v4 配置
- [x] 初始化 `src-tauri/`（`Cargo.toml`、`tauri.conf.json`、`capabilities/default.json`、`main.rs` / `lib.rs`）
- [x] 配置无边框/自定义标题栏窗口风格（适配 macOS 交通灯与暗色主题）
- [x] 建立 `src/lib/ipc.ts` 封装与示例 Command（`ping` / `get_app_info`）验证前后端连通
- [x] 搭建三栏桌面端基础布局骨架：左侧导航栏（Sidebar）、中间主内容区（Main View）、底部播放控制栏（PlayerBar）

---

## Phase 2：本地曲库扫描、元数据解析与 SQLite 持久化（已完成）

- [x] 引入 Rust 依赖：`walkdir`、`lofty`、`rusqlite`、`serde`、`sha2`、`hex`、`tauri-plugin-dialog`
- [x] 设计 SQLite Schema 与自动迁移：`folders`、`tracks`、`playlists`、`playlist_tracks`
- [x] 实现后台异步目录递归扫描与增量更新，通过 Tauri Event `library://scan-progress` 实时推送进度
- [x] 使用 `lofty` 提取音频标签与内嵌封面，按内容 SHA-256 缓存至 `app_cache_dir/covers/`
- [x] 前端实现全部歌曲虚拟列表（`@tanstack/react-virtual`）、专辑网格、歌手分栏、实时搜索与多字段排序

---

## Phase 3：核心播放引擎与播放队列（已完成）

- [x] 实现 `playerStore`（Zustand）：队列、当前曲目、播放/暂停、上一首/下一首、列表/单曲/顺序循环、随机模式、音量与静音持久化
- [x] 接入 Web Audio 播放内核与精准进度条拖拽、播放结束自动切歌、播放次数与最近播放记录
- [x] 实现可交互 `PlayerBar` 与右侧「当前播放队列」抽屉（点击切歌、上下排序、移除、清空）
- [x] 支持整张专辑、歌手全部歌曲、歌单或筛选结果一键播放，以及「下一首播放 / 加入队列」

---

## Phase 4：歌词同步、歌单管理与沉浸式播放页（已完成）

- [x] Rust 侧实现同目录 `.lrc` 歌词文件读取与音频内嵌歌词（LYRICS/USLT）提取
- [x] 前端实现 LRC 时间轴解析器（支持多时间戳与 `[offset]`）与二分查找高亮，支持点击歌词跳转进度
- [x] 打造全屏沉浸式播放页（封面动态高斯模糊背景、大尺寸专辑图、实时频谱可视化 Canvas、平滑滚动歌词）
- [x] 完善歌单管理：侧边栏新建歌单、重命名/删除歌单、红心「我喜欢的」、歌曲菜单添加到/移除出歌单

---

## Phase 5：系统级桌面集成与音频进阶能力（已完成）

- [x] 系统托盘（Tray Icon）：托盘菜单控制显示窗口、播放/暂停、上一首、下一首、退出；关闭窗口自动最小化到托盘
- [x] 全局键盘快捷键（Space、方向键、Cmd/Ctrl+方向键、M、L、Esc）与系统 Media Session 集成
- [x] 深色毛玻璃 / 浅色极简主题切换与持久化，播放时主界面透出当前封面动态氛围光
- [x] 10 段 Web Audio EQ 均衡器（开关、6 套预设 + 10 频段独立调节持久化）

---

## Phase 6：打磨、测试与打包发布（已完成）

- [x] 编写 Rust 核心单元测试（SQLite CRUD 与音频格式识别）与前端 LRC 解析单元测试（`node --test` 通过）
- [x] 异常边界处理（缺失封面兜底、播放异常 Toast 提示、失效曲目增量清理）
- [x] 配置全套应用图标与跨平台打包配置
- [x] 执行 `cargo test`、`cargo clippy -- -D warnings` 与 `pnpm tauri build --bundles app` 全部通过（产物 `Luohen MusicPlayer.app`，13.95 MiB）
