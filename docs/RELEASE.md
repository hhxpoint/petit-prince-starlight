# 发布手册

## 版本

当前：`0.2.0`（四星球章节版）

版本号写在 `package.json` 的 `version`。发布前同步：

- `README.md` 的版本状态
- `CHANGELOG.md`
- `docs/RELEASE_NOTES.md`
- git tag `vX.Y.Z`

## 本地构建

```bash
npm ci
npm test
npm run build
npm run build:wechat
npm run package:desktop
```

产物：

| 产物 | 路径 | 用途 |
|---|---|---|
| Web | `dist/` | 任意静态托管、GitHub Pages、itch.io |
| 微信 | `dist-wechat/` | 微信开发者工具导入 |
| Windows | `release/PetitPrince-Starlight-0.2.0-x64.exe` | 便携客户端 |
| 明信片 | 游戏内「留一张明信片」 | 网页/桌面下载 PNG |

## 一键发布（GitHub Actions）

1. 提交并推送 `main`。
2. 打 tag 并推送：

```bash
git tag v0.2.0
git push origin v0.2.0
```

3. `.github/workflows/release.yml` 会在 `windows-latest` 上：
   - 跑 24 个单元测试
   - 构建 Web 与微信包
   - 打包 Windows portable
   - 创建 GitHub Release 并附上：
     - `PetitPrince-Starlight-v0.2.0-web.zip`
     - `PetitPrince-Starlight-v0.2.0-wechat.zip`
     - `PetitPrince-Starlight-0.2.0-x64.exe`
4. 在 Release 页面补充四星球更新说明与 SHA-256。

### 手动上传微信

微信不能通过 GitHub Actions 直接上传，需要：

1. 在微信公众平台创建小游戏，拿到 AppID。
2. 修改 `wechat/project.config.json` 的 `appid`（只改本地/CI secret，不要提交真实密钥）。
3. 用微信开发者工具打开 `dist-wechat/`，上传体验版。
4. 在后台配置隐私协议、类目、版本说明。

## GitHub Pages

`pages.yml` 在 `main` 更新后自动构建并发布：

https://hhxpoint.github.io/petit-prince-starlight/

首次需要在仓库 Settings → Pages → Source 选择 **GitHub Actions**（工作流也会尝试启用，但组织策略可能覆盖）。

## 发布前检查清单

- [ ] `npm test` 全部通过（24 个）。
- [ ] `npm run build` 无 TS 错误。
- [ ] `npm run build:wechat` 主包 < 4 MB（当前约 0.73 MB）。
- [ ] Web：标题 → 开始 → 四束星光 → 启程星图。
- [ ] Web：三颗星球各完成章节 → 星忆 3/3 → 回 B-612 → 终章。
- [ ] Web：狐狸跟随、每章狐狸记忆可触发。
- [ ] Web：刷新页面后「继续」能恢复当前星球与章节进度。
- [ ] 移动端：竖屏星图列表、横屏轨道图、摇杆/跳跃/互动/帮助/留影可点。
- [ ] 微信 mock 启动、星球切换、星图无 pageerror；真机再跑一轮。
- [ ] 桌面 portable：双击能打开；F11 全屏；离线可玩。
- [ ] 明信片能下载；图片里没有 HUD。
- [ ] README 截图是最新版本（四星球 + 星图 + 终章）。
- [ ] NOTICE / LICENSE / 第三方许可完整。

## 已知限制（0.2.0）

- Windows portable 未代码签名，SmartScreen 会提示。
- 微信端未接开放数据域、分享、排行榜；未做全面真机 GPU 矩阵。
- 三颗故事星球是轻量章节，场景密度低于 B-612；不做精确角色位置存档，继续游戏会落在当前星球起点。
- 没有手柄支持；键鼠与触摸已覆盖。
- 桌面端内置 Chromium，包体约 74 MB；后续可评估 Tauri/WebView2 方案。

## 回滚

- 代码回滚：`git revert` 或重新部署上一个 tag。
- 微信：后台回退线上版本。
- 桌面：Release 保留旧版本，不要覆盖同名资产。
