# 架构说明

## 1. 总览

```
                   +-----------------------------+
                   |        src/main.ts          |  web / desktop entry
                   +--------------+--------------+
                                  |
             +--------------------v---------------------+
             |              Game (game.ts)              |
             |  state machine · camera · input · save   |
             +----+----------+-----------+---------+----+
                  |          |           |         |
            +-----v---+ +----v-----+ +---v-----+ +-v-----------+
            |  World  | |   UI     | | Audio   | | PostPipeline|
            | planet  | | Canvas   | | WebAudio| | composer    |
            | sky     | | HUD      | |         | | bloom+grade |
            | props   | |          | |         | |             |
            +---------+ +----------+ +---------+ +-------------+
                  |
        +---------v----------+-------------------+
        |  WeChat adapter    |  Web/Electron     |
        |  wx.createCanvas   |  HTMLCanvas       |
        |  offscreen 2D      |  DOM events       |
        +--------------------+-------------------+
```

## 2. 目录

```
src/
  main.ts                 web/Electron 启动
  style.css               boot 页与全屏画布
  core/                   math, noise, rng, canvas, audio
  game/
    game.ts               主状态机（标题/游玩/对话/结尾）
    progress.ts           任务、时间、星光、星忆、HUD 数据
    planets.ts            四星球元数据、章节任务、固定签名光
    narrative.ts          原创叙事文本
    save.ts               v3 存档 + v2 迁移
  world/
    layout.ts             B-612 的地标经纬度、球面工具
    terrain.ts            高度场、地形网格、顶点色、路径条带
    planet.ts             植被、水、实例化、蝴蝶、云？(云在 sky)
    sky.ts                天空 shader、星星、云、太阳/补光
    landmarks.ts          玫瑰、火山、猴面包树、灯、狐狸、瞭望台
    characters.ts         小王子、狐狸、围巾、身体动画
    storyPlanet.ts        三颗故事星球的程序化地形、地标、NPC、灯光
    storyCharacters.ts    守灯人、商人、国王
    particles.ts          萤火虫、花瓣、粒子爆发、池雾
    materials.ts          色板、toon ramp、轮廓、材质工厂
    textures.ts           程序化 CanvasTexture
  render/post.ts          EffectComposer + UnrealBloom + 调色
  ui/hud.ts               全 Canvas HUD（跨 Web/微信）
  platform/               GamePlatform 接口与 Web 实现
  mini/                   微信入口、wx adapter、boot
scripts/
  build-wechat.mjs        esbuild 单文件打包
  mini-smoke.mjs          用 mock wx 在 Chromium 中加载微信包
  visual-check.mjs        Playwright 截图
tests/                    vitest 单元测试
desktop/                  Electron 主进程与图标
wechat/                   game.json / project.config.json 模板
.github/workflows/        CI / Release / Pages
```

## 3. 世界坐标与球面

- 星球中心在原点，基准半径 `PLANET_RADIUS = 17`，地形位移 `TERRAIN_HEIGHT = 2.25`。
- 位置用单位方向向量 `dir` 表示；`surfacePointAt(dir)` = `dir * (R + h(dir) * H)`。
- 相机、角色、狐狸、树、灯都使用局部 up = `dir` / 地形法线。
- 移动时先把输入投影到相机切平面，再沿球面推进：

```ts
nextDir = normalize(dir + tangent * (speed * dt / R))
```

- 相机采用“当前星球切平面上的 yaw + pitch”，不依赖角色朝向，因此环顾与转向不会互相追赶。
- 地形高度由 3D value noise / FBM 混合，并对玫瑰园、池塘、火山、灯等区域做平整或下凹，保证可站可走。

## 4. 状态机

```
title ──开始/继续──▶ playing ──E/触摸──▶ dialogue ──最后一行──▶ playing
   │                     │                                   │
   │                     ├── M / 星图图标 ──▶ map ──选择──▶ travel ──▶ playing (new planet)
   │                     │
   │                     └── 四束星光 + 玫瑰 ──▶ 星图 ──▶ 三颗星球 ──▶ 终章
   └────────────────────────────── 载入已通关存档 ──────────▶ ending
```

- `playing` 内还有 `overlay: help|journal|map`、`photo` 与 `travel` 三个非阻塞/半阻塞子状态。
- 对话会冻结玩家移动与时间（B-612），但保留环境动画与相机。
- 星图旅行是 2.15 秒的黑场星流：0.52 处切换星球，结束时播放抵达对白。
- 结尾把相机切换到玫瑰侧前方的镜头，文本在左，玫瑰/小王子/狐狸同框。
- 任务状态是纯数据，所有推进函数返回新对象，便于存档与测试。

## 4.1 多星球运行时

- **B-612** 继续使用 `PlanetWorld + Landmarks`（完整关卡、池塘、火山、昼夜）。
- **三颗故事星球** 使用 `StoryPlanet`：同构的球面地形、低多边形植被、主题地标、一个 NPC、2–3 个可交互目标。
- `Game.enterPlanet(id)` 切换可见 group、玩家起点、天空时间、狐狸/粒子/HUD；一次只保留一个 story group。
- `Game.activeSurfaceRadiusAt / activeNormalAt / activeBlocked / activeTargets` 把 B-612 与故事星球统一到同一套移动、相机和交互接口。
- 星忆、章节状态、当前星球都进入 `GameState`；`fox` 同行由 `spaceFox` 单独管理。
- `chapterTasks / chapterObjective / resourceFor` 让 HUD 不需要知道具体星球实现。

## 5. 存档

- Key: `petit-prince-starlight.save.v3`；读取时回退到 v2 key 并迁移。
- 保存：当前星球、B-612 进度、三章进度、星忆/狐狸记忆、时间、游玩秒数、访问点、设置、是否看过开场。
- v2 迁移：旧 `finished` 存档视为“B-612 已完成、星图已解锁”，`finished` 重置为 false，让老玩家可以继续新章节。
- 每 5 秒自动保存，任务完成/进入结尾/切换设置/旅行时立即保存。
- 读取使用 `sanitizeState` 对所有字段 clamp / 类型校验；坏档回退到默认。
- 微信使用 `wx.getStorageSync/setStorageSync`；Web 使用 localStorage（异常时静默降级）。

## 6. 渲染管线

```
WebGLRenderer (ACES, sRGB)
  └─ EffectComposer
       ├─ RenderPass
       ├─ UnrealBloomPass (0.25–0.45, threshold .82)
       ├─ OutputPass
       └─ GradePass (sRGB, vignette, grain, cool-shadow/warm-highlight)
  └─ HUD plane (orthographic, depthTest false, rendered after composer)
```

- HUD 每帧都要重新合成；只有状态变化时才重绘 2D canvas，避免每帧 upload。
- 低档位完全跳过 composer，直接 render；HUD 仍正常合成。
- 所有 UI 都在一张 CanvasTexture 上，保证 Web/微信一致，并且不依赖 DOM。

## 7. 跨端

### Web / Desktop
- `WebPlatform` 监听 pointer/keyboard/wheel/resize/visibility，`canvas` 是 DOM canvas。
- Electron 用 `loadFile(dist/index.html)`；Vite `base:'./'` 保证 file:// 可加载分包。

### WeChat
- `src/mini/adapter.ts` 在任何 three 模块之前注入 `window/document/navigator/requestAnimationFrame`。
- 用 `wx.createCanvas()` 创建**唯一**上屏 canvas；2D HUD 使用 `wx.createOffscreenCanvas({type:'2d'})`，作为 CanvasTexture 上传。
- 上屏 canvas 被一个 Proxy 包装，`width/height` setter 会同步到底层 canvas，以配合 renderer 的 DPR 变化。
- 触摸事件统一转换为 `PointerInput`；无键盘、无滚轮。
- WebGL1 设备自动强制 `low` 画质。
- 主包实测 < 1 MB，低于 4 MB 限制。

## 8. 性能策略

- 树/草/花/三叶草/树影全部 InstancedMesh，每类一个 draw call。
- 地形单一 mesh；低/中/高三档细分。
- 草地 wind 用 `onBeforeCompile` 的顶点扰动，不重建几何。
- 阴影只在有意义的档位开启；UI 的 Canvas 重绘有 12ms 上限。
- 自动档由平台与 GPU 检测决定：移动/集成显卡优先 low，独显 balanced；用户可随时手选 high/balanced/low。

## 9. 测试

- `npm test`：任务推进、存档清洗、地形确定性/水盆/法线。
- `npm run build:wechat`：类型检查 + esbuild 打包 + 主包体积门禁。
- `node scripts/mini-smoke.mjs`：mock `wx`，在 Chromium 中加载微信包，确认标题/画布/Three 初始化。
- `node scripts/visual-check.mjs ...`：Playwright 截图与运行时错误收集。
- CI 在 Node 20 上重复单元测试、Web 构建、微信构建。

## 10. 已知边界

- 微信真机尚需在开发者工具/手机上跑一轮（本仓库的 mock 覆盖启动路径，不覆盖微信 GPU 驱动差异）。
- 桌面安装包未签名；Windows SmartScreen 会提示未知发布者。
- 目前只有一颗星球与一条主线；星系结构、更多互动物是后续版本。
