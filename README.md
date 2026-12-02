# 小王子 · 星旅

> 在一颗很小的星球上，重新学会告别，也重新学会留下。

一个用代码生成的、手绘质感的 3D 星球漫游。你扮演回到 B-612 的小王子，替玫瑰浇水、拔掉猴面包树幼苗、清理火山、在入夜后点灯，最后把四束星光交给玫瑰。没有失败，没有倒计时，只有一颗可以慢慢走完的星球。

**Web / 微信小游戏 / Windows 桌面客户端** 三端同源。

[![CI](https://github.com/hhxpoint/petit-prince-starlight/actions/workflows/ci.yml/badge.svg)](https://github.com/hhxpoint/petit-prince-starlight/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/hhxpoint/petit-prince-starlight?color=e8c78d)](https://github.com/hhxpoint/petit-prince-starlight/releases)
[![Web](https://img.shields.io/badge/play-web-7e9b64)](https://hhxpoint.github.io/petit-prince-starlight/)
[![WeChat](https://img.shields.io/badge/wechat-mini%20game-07c160)](docs/WECHAT.md)
[![License: MIT](https://img.shields.io/badge/license-MIT-f3e8d2)](LICENSE)

![标题画面](docs/media/title.png)

![游戏画面](docs/media/gameplay.png)

---

## 现在可以玩什么

- **一颗完整的小星球**：球面地形、曲率、路径、池塘、树线、云层、昼与夜，全部程序化生成。
- **一条完整的心愿链**：浇三次水 → 拔五株猴面包树幼苗 → 清理两座火山 → 入夜点灯 → 回到玫瑰完成结尾。
- **一只可以驯养的狐狸**：在麦田停下，听它说完，它会跟着你走。
- **黄昏到星夜**：6 分钟一个昼夜循环；灯光、萤火虫、星空、玫瑰的辉光会随时间变化。
- **留影模式**：按 `P` 收起 HUD，观察星球；通关后可生成一张带边框的明信片。
- **完整的声音**：程序化 WebAudio 配乐、风声、水声、脚步与铃；可一键静音。
- **三端**：Web、微信小游戏、Windows 便携客户端。

### 操作

| 平台 | 行走 | 环顾 | 跳 | 互动 | 其他 |
|---|---|---|---|---|---|
| Web / 桌面 | `WASD` / 方向键 | 拖动鼠标 / 滚轮 | `Space` | `E` | `P` 留影 · `M` 静音 · `Esc` 帮助 |
| 微信 / 触摸 | 左下摇杆 | 拖动画面 | 右下「跳」 | 底部提示 / 轻触 | 右上「?」帮助、「📷」留影 |

没有死亡、掉落或资源耗尽。走累了就停一会儿，星球会自己转。

---

## 快速开始

需要 Node.js 20+、npm 10+。

```bash
git clone https://github.com/hhxpoint/petit-prince-starlight.git
cd petit-prince-starlight
npm ci
npm run dev
```

打开 `http://127.0.0.1:5179/`。

直接看开场（跳过标题、锁定高画质、瞬移相机）：

```text
http://127.0.0.1:5179/?play=1&fresh=1&quality=high&instant=1
```

## 构建

```bash
npm run test          # 16 个单元测试
npm run build         # 类型检查 + Web 生产包（dist/）
npm run build:wechat  # 微信小游戏单文件包（dist-wechat/）
npm run test:mini     # 微信包 + mock wx 冒烟
npm run package:desktop  # Windows 便携版（release/）
```

### Web

`dist/` 可直接部署到任意静态托管。GitHub Pages 由 [pages.yml](.github/workflows/pages.yml) 自动发布。

### 微信小游戏

产物在 `dist-wechat/`，主包约 **0.69 MB**（限制 4 MB）：

1. 微信开发者工具 → 导入小游戏 → 选择 `dist-wechat/`。
2. 将 `project.config.json` 的 `appid` 换成自己的。
3. 真机预览。详见 [docs/WECHAT.md](docs/WECHAT.md)。

### Windows 客户端

`npm run package:desktop` 产出：

```text
release/PetitPrince-Starlight-0.1.0-x64.exe
```

这是 **portable** 单文件，无需安装；首次启动时 Windows 可能提示未知发布者（暂未签名）。

---

## 技术

- **three.js r170 + TypeScript + Vite**，WebGL2 渲染，WebGL1 自动降级。
- **全程序化资产**：地形、树、草、花、水、云、角色、UI 纹理、音效，没有外部模型/图片/音频文件。
- **InstancedMesh** 承载树、草、花、三叶草、树影；单地形 mesh；UI 为单 CanvasTexture。
- **球面行走**：角色位置用方向向量表示，沿切平面移动，相机用局部 yaw/pitch 跟随。
- **跨端 UI**：全 Canvas HUD，不依赖 DOM，因此 Web/Electron/微信完全一致。
- **性能档位**：高/均衡/流畅；自动档按设备与 GPU 选择，帮助面板内可随时切换；微信 WebGL1 强制流畅。
- **可复现**：固定种子，所有程序化内容每次一致。
- **测试**：Vitest（任务/存档/地形）+ mini mock 冒烟 + Playwright 截图脚本。

架构细节见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)，视觉规范见 [docs/ART_BIBLE.md](docs/ART_BIBLE.md)。

## 研究与画风

本项目的视觉方法来自对两个公开作品的研究：

- **The Garden**（SamG-Coder）：夏日傍晚的花园，Rust→WASM→WebGPU，靠密度、湿度、镜面水与大气透视建立“地方感”。
- **Chill Taoist Vibe**：吉卜力式道观山，用低多边形、轻轮廓、分层贴地雾和俯瞰构图把一座山做成盆景。

我们从中提炼的是**方法**（视线通廊、植被成团、暖冷分离、留白、入口仪式），没有复制代码或素材。完整分析见 [docs/RESEARCH.md](docs/RESEARCH.md)。

## 目录

```
src/game/        状态机、任务、叙事、存档
src/world/       球面地形、天空、植被、地标、角色、粒子
src/ui/          Canvas HUD（标题/任务/对话/结局/触摸）
src/platform/    Platform 接口 + Web 实现
src/mini/        微信 adapter 与入口
src/render/      Bloom + 调色
scripts/         微信构建、mini 冒烟、截图
tests/           单元测试
docs/            RESEARCH / ART_BIBLE / ARCHITECTURE / WECHAT / RELEASE
desktop/         Electron 主进程与图标
```

## 版本状态

当前是 **0.1.1 垂直切片**：

- 一颗星球、一条主线、一个结尾、一只狐狸、一颗玫瑰。
- 标题、游戏内、结尾三套镜头；白天到星夜的完整循环。
- Web 端已实测；微信包已用 mock `wx` 在 Chromium 中验证启动路径，仍需真机跑一轮；桌面便携包已构建。

### 下一阶段

- 第二颗星球（点灯人 / 商人 / 国王的星球）与星际航行。
- 更多狐狸互动、玫瑰的个体记忆、日记与收集。
- 微信开放数据域、分享卡片、排行榜。
- 真机性能矩阵与手柄支持。

## 权利说明

代码与原创程序化美术以 MIT 发布。作品是《小王子》的**非官方原创改编**；不使用官方插画、电影素材、配音或原句长引用。不同法域的版权状态不同，商业发行前请阅读 [NOTICE.md](NOTICE.md)。

## License

[MIT](LICENSE) © 2026 hhxpoint and contributors
