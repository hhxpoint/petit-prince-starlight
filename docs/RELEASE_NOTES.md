# 小王子 · 星旅 v0.2.0

四颗星球，一条回家的路。

## 这一版新增

- **B-329 · 点灯人**：沿着灯路走到山脊，听守灯人说话，替他守一次夜，点亮山顶的大灯。
- **B-328 · 商人**：在暖金色的午后数清三罐星。数到第三罐时，你会发现它是空的。
- **B-325 · 国王**：走过红毯，完成三次王家接见，听国王说出那句“我命令你自由”。
- **星图与星际航行**：完成 B-612 的四束星光后解锁。按 `M` 或点右上星图，选择星球，穿过星流抵达。
- **星忆系统**：三颗星球各留下一段星忆；回到 B-612 时玫瑰身边会多一盏光，三段落齐才能进入终章。
- **狐狸同行**：驯养狐狸后，它会跟着你去每一颗星球；每章结束后可以听它说一段记忆。
- **存档 v3**：记录当前星球、章节进度与星忆；0.1.x 的存档会自动迁移到星图时代。

## 下载

- **Windows 便携版**：`PetitPrince-Starlight-0.2.0-x64.exe`（无需安装；暂未签名，SmartScreen 可能提示未知发布者）
- **Web**：`PetitPrince-Starlight-v0.2.0-web.zip`，解压后通过任意静态服务器打开；也可以直接玩 GitHub Pages
- **微信小游戏**：`PetitPrince-Starlight-v0.2.0-wechat.zip`，导入微信开发者工具，替换 AppID 后真机预览
- 校验值：`SHA256SUMS.txt`

## 操作

- Web / 桌面：`WASD` 行走，拖动鼠标环顾，`Space` 跳，`E` 互动，`M` 星图，`P` 留影，`Esc` 帮助
- 触摸：左下摇杆，右下跳，底部提示互动；右上星图 / 帮助 / 留影

没有失败、倒计时或资源耗尽。走累了就停一会儿。

## 说明

- 四颗星球、三端同源；微信主包约 0.73 MB。
- 完全程序化的星球、植被、角色、UI 与 WebAudio 配乐；没有外部模型、图片或音频。
- 自动画质按设备/GPU 选择；帮助面板内可切换高/均衡/流畅。
- 微信包已通过 mock 启动与章节/星图路径验证，仍需真机回归；桌面包已构建但未代码签名。
- 非官方原创改编；不含官方插画/电影素材。详见仓库 `NOTICE.md` 与 `docs/RESEARCH.md`。

- Web 游玩：https://hhxpoint.github.io/petit-prince-starlight/
- 源码与文档：https://github.com/hhxpoint/petit-prince-starlight
- 章节设计：https://github.com/hhxpoint/petit-prince-starlight/blob/main/docs/CHAPTERS.md
