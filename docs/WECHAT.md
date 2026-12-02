# 微信小游戏接入

## 当前状态

- 已有独立入口：`src/mini/entry.ts` + `src/mini/adapter.ts` + `src/mini/boot.ts`。
- `npm run build:wechat` 会产出可直接导入微信开发者工具的 `dist-wechat/`：
  - `game.js`（单文件，three.js 已打包）
  - `game.json`
  - `project.config.json`
- 主包测试：**约 0.73 MB**（限制 4 MB）。
- 启动路径已用 mock `wx` 在 Chromium 中验证：标题页、WebGL、HUD、三颗故事星球与星图均正常创建。
- **尚未做真机帧率/刘海安全区验证**。首次真机测试前请保留低画质默认。

## 导入步骤

1. 在微信开发者工具中新建/导入“小游戏”项目。
2. 项目目录选择 `dist-wechat/`。
3. 把 `project.config.json` 里的 `appid` 从 `touristappid` 换成你自己的小游戏 AppID。
4. 基础库建议 ≥ 2.30；需要 WebGL2 的设备才能开均衡档，WebGL1 会自动降为流畅档。
5. 编译预览；真机扫码测试。

## 目录约束

微信只读取 `dist-wechat/`。不要直接把仓库根目录作为小游戏项目，因为根目录包含 `index.html` 与 node_modules。

## 验证脚本

- `npm run test:mini`：启动、标题、B-612 渲染与 HUD。
- `node scripts/mini-chapters-smoke.mjs`：进入 B-329、打开星图，验证章节运行时的跨端路径。

## 适配器做了什么

- 在 three.js 之前注入 `window` / `document` / `navigator` / `requestAnimationFrame` 等全局。
- 使用 `wx.createCanvas()` 作为唯一上屏 canvas。
- 用 `wx.createOffscreenCanvas({type:'2d'})` 生成 HUD 与程序化纹理。
- 把上屏 canvas 包装成 DOM-like 对象，代理 `width/height`，让 three 的 resize 同步到底层缓冲。
- 把 `wx.onTouchStart/Move/End` 转成与 Web 相同的 `PointerInput`。
- 把 `wx.getStorageSync` 等接入存档。
- 监听 `wx.onShow/onHide` 暂停音频与计时。

## 包体

- 全部模型/纹理/音频都是运行时生成，没有图片或音频文件；
- three.js 压缩后约 500 KB，游戏逻辑（含四星球章节）约 260 KB；
- 如果后续增加大量叙事文本，建议把“设定集/文本”拆成分包，或在构建时按章节裁剪；
- `scripts/build-wechat.mjs` 会在主包 > 4 MB 时直接失败。

## 真机检查清单

- [ ] 横屏方向正确，画面不被刘海/圆角裁切。
- [ ] 首次触摸能启动音频；静音按钮生效。
- [ ] 虚拟摇杆、跳跃、互动、任务/帮助/星图按钮都能点击。
- [ ] 角色能走到玫瑰、池塘边、狐狸、火山、灯；不能走进水面。
- [ ] 完成四束星光后星图出现；竖屏为列表、横屏为轨道图；能抵达三颗故事星球并完成章节。
- [ ] 章节完成后能回到 B-612，三段星忆后进入终章。
- [ ] 连续游玩 5 分钟无崩溃；切后台再回来时间与音频恢复。
- [ ] 低端机帧率 ≥ 25fps；必要时手动切“流畅”。
- [ ] 存档在关闭小游戏后仍存在。

## 已知限制

- 没有接入微信开放数据域/排行榜/分享卡片；这些是发行阶段工作。
- 没有做真机 GPU 白名单；WebGL1 自动降档是兜底。
- `touristappid` 只用于本地预览，不能上传体验版。
