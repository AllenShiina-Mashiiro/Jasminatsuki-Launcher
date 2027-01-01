# Jasminatsuki 茉莉花启动器 / ジャスミナツキ

基于 **Tauri 2 + Vue 3** 的 Windows 游戏启动器。当前为离线版，后续接入博客与游戏档案站，
形成「启动器 ↔ 博客 ↔ 档案站」的账号生态。

---

## 技术栈

| 层 | 选型 | 说明 |
|---|---|---|
| 壳 | Tauri 2 (Rust) | 无边框窗口、托盘、单实例、进程管理、文件系统 |
| UI | Vue 3 `<script setup>` | 单文件组件 |
| 样式 | 原生 CSS（设计令牌） | 玻璃拟态、渐变、粒子，无 UI 框架依赖 |
| 状态 | 自建 reactive store | 轻量，无 Pinia 依赖 |
| 桥接 | `src/services/bridge.js` | Tauri invoke ↔ 浏览器 localStorage 自动降级 |

桥接层让整套 UI 可以脱离 Rust 直接在浏览器里跑；换 Electron 只需要改 `bridge.js`。

---

## 目录结构

```
Jasminatsuki/
├─ src/
│  ├─ App.vue                 # 外壳 + 视图装配
│  ├─ store.js                # 全局状态、动作、派生数据
│  ├─ services/
│  │  ├─ bridge.js            # 与原生壳的唯一通道
│  │  ├─ isolation.js         # 版本隔离目录约定
│  │  ├─ verifier.js          # 清单解析 + 文件校验
│  │  ├─ logger.js            # 运行日志环形缓冲
│  │  └─ avatar.js            # 头像预设 / 图片裁剪压缩
│  ├─ styles/main.css         # 设计令牌 + 全部样式
│  └─ components/
│     ├─ TitleBar.vue         # Logo / 社交行 / 窗口控制
│     ├─ BackgroundArt.vue    # 动态封面背景 + 视差 + 花瓣
│     ├─ SidePanel.vue        # 轮播 + 简介/历程 + 统计卡
│     ├─ LaunchBar.vue        # 版本切换 + 启动选项 + 快捷菜单
│     ├─ Modal.vue            # 弹窗壳（左侧导航）
│     ├─ AvatarPicker.vue     # 预设 + 上传
│     ├─ Onboarding.vue       # 首次启动：昵称 + 头像
│     ├─ SettingsModal.vue    # 设置：账号/常规/下载/关于
│     ├─ GameSettingsModal.vue# 游戏设置：目录/隔离/日志/DLSS
│     ├─ ImportModal.vue      # 本地导入 / 远程更新
│     ├─ AccountModal.vue     # 账号管理（新增/删除/切换）
│     ├─ RepairModal.vue      # 完整性校验与修复
│     └─ Icon.vue             # SVG 图标集
├─ src-tauri/
│  ├─ src/lib.rs              # 全部原生命令
│  ├─ tauri.conf.json
│  ├─ capabilities/default.json
│  └─ icons/
└─ scripts/
   ├─ build.mjs               # Rollup 构建（不依赖 esbuild）
   ├─ serve.mjs               # 本地静态预览
   ├─ check.mjs               # jsdom 渲染与弹窗校验
   └─ check2.mjs              # 版本/账号/校验/持久化校验
```

---

## 版本隔离约定

每个版本一个独立根目录，互不覆盖：

```
D:\Project\Jasminatsuki\data\versions\<versionId>\
  ├─ saves\         存档
  ├─ config\        配置
  ├─ screenshots\   截图
  └─ logs\          游戏日志
```

- 启动时把根目录通过 `JASMINATSUKI_DATA_DIR` 交给游戏侧
- 版本号写进 `JASMINATSUKI_VERSION`
- 导入 2.0 不会覆盖 1.0；移除版本默认保留磁盘文件（可选连同隔离目录一起删）

---

## 开发

```bash
npm install

npm run dev          # Vite dev server :1420
npm run tauri dev    # 桌面窗口（需 Rust + MSVC）

# 受限环境（无 esbuild / 无网络盘探测）
node scripts/build.mjs
node scripts/serve.mjs     # http://127.0.0.1:4173
node scripts/check.mjs     # 渲染 + 弹窗
node scripts/check2.mjs    # 版本 / 账号 / 校验 / 持久化
```

> `npm run build` 走 `scripts/build.mjs`（Rollup + 自写 SFC 插件）；
> 标准 Vite 构建用 `npm run build:vite`。

---

## 功能对照

| 需求 | 实现位置 |
|---|---|
| 首次启动创建昵称 / 头像 | `Onboarding.vue` + `AvatarPicker.vue` |
| 设置内修改昵称 / 头像 / 多账号 | `SettingsModal.vue` 账号页 |
| 新增 / 删除 / 切换账号 | `AccountModal.vue`（离线账号） |
| 动态封面背景 | `BackgroundArt.vue`（gradient / image / video） |
| 简介 / 历程 Tab | `SidePanel.vue` |
| 统计卡（上次启动、版本、是否最新、时长、昵称头像） | `SidePanel.vue` + `stats` |
| 版本切换 | `LaunchBar.vue` 版本浮层 |
| **版本隔离** | `services/isolation.js` + `ensureIsolation()` |
| 本地手动导入 | `ImportModal.vue` → `importLocal` |
| 远程链接更新 | `ImportModal.vue` → `importRemote` |
| **完整性校验 / 修复** | `RepairModal.vue` + `services/verifier.js` |
| DX11 / DX12 / 自动 | `LaunchBar.vue` 分段控件 |
| 日语转区 | `LANG / LC_ALL` 注入 |
| PCL2 风格内存优化 | 勾选 + `-maxmem=` |
| 快捷功能菜单 | 游戏设置 / 检查更新 / 修复 / 快捷方式 / 强制退出 / 截图 |
| 设置：账号 / 常规 / 下载 / 关于 | 含限速、开机自启、关闭行为、协议 |
| 游戏设置：目录 / 重新定位 / 卸载 / 日志 / DLSS | `GameSettingsModal.vue` |
| 运行日志 | `services/logger.js` + 日志页（复制 / 清空） |

---

## 设计基准

- 画布 **1600 × 900**（16:9），最小 1280 × 720
- 强调色 `#62CBCB`，按钮渐变 `#16B0C2 → #3FC6C4 → #6FE0D2`
- 面板 `rgba(34,29,52,.6) → rgba(13,11,22,.78)` + `backdrop-filter: blur(26px) saturate(135%)`
- 左栏 424px 定宽，右侧自适应

---

## 待办

- [ ] 真实下载引擎（分块并发、断点续传、限速落地）
- [ ] 远程清单签名校验（SHA-256 + 公钥）
- [ ] 差量更新（HDiffPatch）
- [ ] 游戏侧存档目录联接（不认环境变量的游戏）
- [ ] i18n 词条抽取（中 / 日 / 英）
- [ ] 账号与博客 / 档案站的 OAuth 绑定