# 发布手册

## 版本

当前：`0.1.0`（垂直切片）

版本号写在 `package.json` 的 `version`。发布前同步：

- `README.md` 的版本状态
- `CHANGELOG.md`（可选）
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
| Windows | `release/PetitPrince-Starlight-x.y.z-x64.exe` | 便携客户端 |
| 明信片 | 游戏内「留一张明信片」 | 网页/桌面下载 PNG |

## 一键发布（GitHub Actions）

1. 提交并推送 `main`。
2. 打 tag 并推送：

```bash
git tag v0.1.0
git push origin v0.1.0
```

3. `.github/workflows/release.yml` 会在 `windows-latest` 上：
   - 跑单元测试
   - 构建 Web 与微信包
   - 打包 Windows portable
   - 创建 GitHub Release 并附上：
     - `PetitPrince-Starlight-<version>-web.zip`
     - `PetitPrince-Starlight-<version>-wechat.zip`
     - `PetitPrince-Starlight-<version>-x64.exe`
4. 在 Release 页面补充更新说明。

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

- [ ] `npm test` 全部通过。
- [ ] `npm run build` 无 TS 错误。
- [ ] `npm run build:wechat` 主包 < 4 MB。
- [ ] Web：标题 → 开始 → 浇水三次 → 走完四个心愿 → 结尾可复现。
- [ ] Web：刷新页面后「继续上一次的星光」能恢复。
- [ ] 移动端：摇杆/跳跃/互动/帮助/留影可点，横屏无裁切。
- [ ] 微信 mock 启动无 pageerror；真机再跑一轮。
- [ ] 桌面 portable：双击能打开；F11 全屏；离线可玩。
- [ ] 明信片能下载；图片里没有 HUD。
- [ ] README 截图是最新版本。
- [ ] NOTICE / LICENSE / 第三方许可完整。

## 已知限制（0.1.0）

- Windows portable 未代码签名，SmartScreen 会提示。
- 微信端未接开放数据域、分享、排行榜；未做全面真机 GPU 矩阵。
- 只有一颗星球；存档不记录角色精确位置，继续游戏从玫瑰园开始。
- 没有手柄支持；键鼠与触摸已覆盖。
- 桌面端内置 Chromium，包体约 71 MB；后续可评估 Tauri/WebView2 方案。

## 回滚

- 代码回滚：`git revert` 或重新部署上一个 tag。
- 微信：后台回退线上版本。
- 桌面：Release 保留旧版本，不要覆盖同名资产。
