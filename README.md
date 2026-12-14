# ChronoFlow · 个人时间管理系统

全栈个人时间管理系统，采用 **React + Vite + TypeScript + Tailwind CSS** 前端与 **Node.js + Express + SQLite** 后端，数据完全保存在项目本地 SQLite 文件中，内置 **AI 专注习惯智能助手**（支持接入免费大语言模型）。

## 快速启动

```bash
# 首次运行（如尚未安装依赖）
npm run install:all

# 一键同时启动后端 (3001) 与前端 (5173)
npm run dev
```

启动后在浏览器访问：`http://localhost:5173`

## 核心功能

- **实时计时与番茄钟**：支持正向计时与 15/25/45/60 分钟番茄钟倒计时，计时状态持久化在 SQLite 中，刷新页面不丢失。
- **每日时间轴与手动补录**：06:00–24:00 纵向时间轴视图与列表视图自由切换，点击空白时段快捷补录，支持时间重叠提示与编辑删除。
- **每日复盘笔记**：按日期记录今日心情状态与文字复盘，并与 AI 助手联动。
- **多维度统计分析**：支持当日 / 近 7 天 / 近 30 天维度，包含分类耗时环形图、每日投入趋势柱状图、24 小时高效时段分布图。
- **AI 专注习惯智能助手**：
  - 自动读取本地近期时间记录与复盘笔记，提供个性化专注改进建议。
  - 预设 **Google Gemini（免费额度）**、**硅基流动 SiliconFlow**、**Groq**、**OpenRouter**、**本地 Ollama** 配置模板。
  - 未配置 API Key 时自动启用内置本地规则诊断引擎。
- **数据本地持久化与备份**：桌面全栈版存储在 `server/data/timemanage.db`；手机 App 版存储在设备本地 IndexedDB，支持在「分类与备份」页面一键导出 JSON 备份与导入恢复。

## 打包 Android 手机 App（APK）

项目已集成 **Capacitor + IndexedDB 本地离线存储**，并针对手机竖屏优化了底部毛玻璃导航栏、安全区留白与番茄钟进度圆环：

### 方式一：本机 Android Studio 打包
```bash
# 1. 构建手机端前端并同步到 Android 原生工程
npm --prefix client run cap:sync

# 2. 用 Android Studio 打开 client/android 目录
npm --prefix client run cap:open
```
在 Android Studio 中点击 `Build → Build Bundle(s) / APK(s) → Build APK(s)` 即可生成安装包。

### 方式二：GitHub Actions 云端免费自动打包（免装 Android Studio）
将项目推送到 GitHub 仓库后，已内置的 `.github/workflows/build-android-apk.yml` 会自动在云端编译并上传 `ChronoFlow-Android-APK`（`app-debug.apk`），在仓库 **Actions** 页面直接下载安装到安卓手机即可。
