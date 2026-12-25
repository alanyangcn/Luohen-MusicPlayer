# Luohen MusicPlayer

一款基于 **Tauri 2 + React + TypeScript + Tailwind CSS + Rust** 打造的轻量级、高颜值跨平台本地音乐播放器。

## 核心特性规划

- **轻量高性能**：基于 Tauri 2 构建，低内存占用、极速冷启动。
- **极速本地曲库**：Rust 多线程扫描本地音频目录，基于 `lofty` 解析标签与封面，SQLite 本地索引毫秒级搜索。
- **多格式音频支持**：支持 MP3、FLAC、WAV、M4A、OGG 等常见有损/无损音频格式。
- **完整播放体验**：播放队列管理、顺序/单曲循环/随机模式、桌面歌词与沉浸式滚动歌词页。
- **系统级桌面集成**：全局媒体快捷键、系统托盘控制、Now Playing 媒体信息同步。

## 技术栈

| 层级 | 技术选型 |
| :--- | :--- |
| **桌面容器** | Tauri 2 |
| **前端框架** | React 19 + TypeScript + Vite |
| **样式与 UI** | Tailwind CSS v4 + Lucide Icons |
| **状态管理** | Zustand |
| **后端语言** | Rust (`lofty`, `rusqlite`, `walkdir`, `symphonia` / `rodio`) |
| **包管理** | pnpm |

## 目录结构

```text
Luohen-MusicPlayer/
├── AGENTS.md                 # AI 与开发者协作规范
├── README.md                 # 项目说明文档
├── docs/
│   └── DEVELOPMENT_PLAN.md   # 分阶段开发计划
├── src/                      # React + TypeScript 前端源码
│   ├── app/                  # 应用入口与布局
│   ├── components/           # 通用 UI 组件
│   ├── features/             # 业务模块（library / player / playlist / lyrics / settings）
│   ├── stores/               # Zustand 状态管理
│   ├── hooks/                # 自定义 Hooks
│   ├── lib/                  # Tauri IPC 封装与工具函数
│   ├── types/                # TypeScript 类型定义
│   └── styles/               # 全局样式与主题
├── src-tauri/                # Tauri 2 Rust 后端
│   ├── src/
│   │   ├── commands/         # Tauri IPC 命令层
│   │   ├── audio/            # 音频引擎模块
│   │   ├── scanner/          # 目录扫描模块
│   │   ├── metadata/         # 元数据与歌词解析
│   │   ├── db/               # SQLite 数据持久化
│   │   └── models/           # 数据模型
│   ├── capabilities/         # Tauri 权限配置
│   └── icons/                # 应用图标
└── public/                   # 静态资源
```

## 本地开发环境要求

- **Node.js** >= 20（当前环境：`v26.10.0`）
- **pnpm** >= 9（当前环境：`12.14.0`）
- **Rust / Cargo** stable（当前环境：`1.100.0`）
- **macOS**：Xcode Command Line Tools

## 快速开始（待 Phase 1 初始化后可用）

```bash
# 1. 安装前端依赖
pnpm install

# 2. 启动 Tauri 开发模式（同时拉起 Vite 前端与 Rust 后端）
pnpm tauri dev

# 3. 类型检查与构建打包
pnpm typecheck
pnpm tauri build
```

## 开发路线图

详细分阶段任务与验收标准请查阅 [docs/DEVELOPMENT_PLAN.md](./docs/DEVELOPMENT_PLAN.md)。
