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

---

## V2 体验升级（已完成）

- [x] **迭代 1 — LRCLIB 自动在线同步歌词**：Rust 侧集成 `lrclib.net` 免 Key 同步歌词匹配与本地磁盘缓存（`app_cache_dir/lyrics/`），本地曲目与在线歌曲均可自动滚动歌词，沉浸式播放页支持 `-0.5s / +0.5s` 歌词偏移微调
- [x] **迭代 2 — 睡眠定时、倍速与曲目详情**：底部播放栏新增睡眠定时关闭（15/30/45/60 分钟或播完当前曲目停止）、`0.75x–2.0x` 倍速调节、曲目详情弹窗及一键在 Finder 中定位本地文件
- [x] **迭代 3 — 在线发现分页与一键下载入库**：在线免费曲库（Audius）与全球电台（Radio Browser）支持真分页与 HTTPS 安全流过滤；Audius 免费歌曲支持一键下载至 `~/Music/LuohenDownloads` 并自动解析入库 SQLite
- [x] **迭代 4 — 桌面端交互打磨**：曲库支持右键上下文菜单、底部播放栏支持窗口置顶（Always on Top）、首页增加曲库总时长与无损占比统计

---

## V3 Bug 修复、UI 质感与功能扩展（已完成）

- [x] **核心 Bug 修复**：修复 `CoverArt` 切歌失败状态残留、彻底移除浅色模式 `filter: invert` 改用原生 CSS 变量语义化主题、修复睡眠定时弹窗外点不关闭、优化直播电台 `LIVE` 状态展示
- [x] **播放栏单行实时迷你歌词**：引入共享 `lyricsStore`，切歌自动加载同步歌词，底部播放栏支持「词」开关实时显示当前句歌词
- [x] **悬浮迷你播放器模式**：支持一键切换 390×160 悬浮迷你窗（旋转封面、实时歌词、基础播控、置顶与一键还原大窗）
- [x] **便捷导入与检索**：支持将本地音乐文件夹直接拖拽进窗口自动扫描入库，在线发现新增持久化「最近搜索」历史芯片与一键清空

## V4 网易云音乐曲库检索

- [x] 在线发现加入网易云热歌榜、新歌榜、飙升榜和歌曲搜索，每页 20 条。Rust 直接请求网易云的非正式接口，接口变化可能影响可用性。
- [x] 用 Tauri 子 WebView 在主窗口显示网易云官方的「我的音乐」和歌曲页面。由官方页面管理会话和在线播放。返回曲库会关闭该页面并停止网页播放。未接入 Luohen 原生队列、EQ 或下载。
- [x] 限制页面导航至 music.163.com 的 HTTPS 地址，禁止弹窗和下载。仅本地 main WebView 可使用应用命令及插件权限。应用不提取登录 Cookie。
- 验证步骤：在 src-tauri 下执行 `cargo test -- --include-ignored` 检查联网分页与导航限制。在「在线发现 → 网易云音乐」中选择可播放歌曲并用官方播放按钮验证。返回曲库检查播放停止。
- [ ] 在线播放权限和实际出声尚未验证。

## V5 QQ 音乐账号与歌单

- [x] 在「在线发现 → QQ 音乐」提供原生桌面二维码、等待扫码、手机确认、重试和退出登录。使用 QQ 音乐 App 扫码。账号凭据只存在 Rust 进程内存中，关闭窗口到托盘时仍保留，退出登录或彻底退出应用后清除。
- [x] 已实现自建歌单读取和每页 30 首的曲目浏览。未接入 QQ 音乐音频流或播放栏，不使用网页和本地文件匹配。
- 技术依赖为 [YAQMC/qm-api-rs](https://github.com/YAQMC/qm-api-rs/tree/2ebb8d6324e72a3130890831fa0d6b6c750a89fe) 的非官方桌面账号接口。该库以 GPL-3.0-or-later 发布，分发前需审查许可证兼容性。为满足其版本约束，Cargo.lock 将 uuid 从 1.30.0 调整到 1.26.1。
- 验证步骤：在 src-tauri 运行 `cargo test -- --include-ignored`，检查二维码生成、连接状态和会话隔离。客户端点击「获取登录二维码」，检查取消和重新获取。手机确认后检查歌单、翻页及退出登录。
- [ ] 本人扫码后的账号会话、私人歌单数据和分页待验证。
