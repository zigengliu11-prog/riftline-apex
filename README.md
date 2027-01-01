# 裂境战线 · Riftline Studio

这是可继续开发的 V23 工程。把包含本文件、`package.json` 和 `src` 的整个目录作为 Antigravity 的本地项目打开。请在这个副本里修改。发布账号与凭据留在原工作区。

## 第一次运行

这是云端对话用的源码包，省略了可重新生成的 `dist/index.html`。请解压后进入 `Riftline-Studio`，使用 Node.js 24，先运行 `npm ci`，再运行 `npm run build`。构建完成后可用 `npm start` 预览，Windows 也可双击 `Start-Game.cmd`。按 Ctrl+C 停止服务。

修改源码时，在工程根目录打开终端，依次运行

```sh
npm ci
npm run dev
```

打开 [本地开发页](http://127.0.0.1:4173/)。保存 `src/` 后刷新网页即可重新构建。运行开发服务和成品服务时，请使用不同端口，或先关掉原服务。开发服务默认只监听本机。另一个设备无法打开你电脑的 127.0.0.1 链接。

## 常用命令

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 调试源码。第一次打开及更新后刷新时生成 `.preview/index.html` |
| `npm run build` | 生成单文件 `dist/index.html`，可用于静态托管 |
| `npm start` | 本机运行上一次构建的成品 |
| `npm run build:split` | 生成分块加载版 `dist-split/`，发布时使用整个目录 |
| `npm test` | 离线回归测试，覆盖战斗、移动、地图、房间与丢包 |
| `npm run test:browser` | 打开本机临时端口，用 Chrome、Edge 或 Playwright Chromium 验证进入战局 |
| `npm run test:relay` | 本机内存数据库测试普通房间收发 |
| `npm run build:relay` | 生成 `regional/Play.html` 和 `worker/index.js`，用于可选的自有服务器 |

构建不会自动上传，也不会改变正式网址。单独运行开发服务不需要云账号。依赖清单和 lockfile 已随包提供，依赖目录不装入 ZIP。

## 地图与战斗

- 默认地图为钢铁大动脉。四种模式为机动据点、情报截流、跃迁前线、王牌猎杀，每种模式有四张地图。
- 五名可选战员使用共用骨骼、不同体型和配件。测试时留意换装、第一人称枪械、开镜移动和射击动作。
- 好友房最多 12 席，空位由机器人填补。房主选择「创建好友房」和「创建并复制邀请链接」，将整条链接发给好友。好友直接打开后自动加入，点击画面捕获鼠标。房主应保持对局开启。

## 源文件导航

| 位置 | 主要职责 |
| --- | --- |
| `src/frame.html`、`src/app.js` | 大厅、界面、输入、帧循环与房间入口 |
| `src/walk.js`、`src/motion.js` | 第一人称操作、碰撞、跑墙与网络角色运动 |
| `src/gun.js`、`src/effects.js`、`src/overlay.js` | 武器、射击特效与 HUD |
| `src/rules.js`、`src/match.js` | 玩法、角色数值、地图入口、机器人和命中判定 |
| `src/train.js`、`src/rolling.js`、`src/railFX.js` | 列车地图、结构、环境与机关效果 |
| `src/dress.js`、`src/landscape.js`、`src/landmarks.js`、`src/interior.js` | 场景、材质、地貌与建筑 |
| `src/rig.glb`、`src/rigged.js`、`src/morphology.js`、`src/kits.js`、`src/skin.js` | 模型、动画、体型和外观 |
| `src/*.webp`、`src/postcards.js` | 场景贴图与内嵌的地图预览 |
| `src/foley.js`、`src/bootBank.js`、`src/battleAudio.js`、`src/soundSettings.js` | 音效及不同阵营的音量设置 |
| `tools/footsteps.raw`、`tools/cut-boots.cjs` | 脚步声原始采样与重建脚本 |
| `src/room.js`、`src/net.js`、`src/friends.js`、`src/rescue.js` | 房主判定、分享邀请、直连、备用配对及加密中继 |
| `src/relay.js`、`drizzle/`、`regional/` | 可选 Worker、数据库结构与独立 Node 服务 |
| `tests/`、`devserver.cjs` | 自动化回归、浏览器和 12 席网络测试 |

游戏模型与素材按原工程交接。第三方依赖许可见 `licenses/` 与各 npm 包。工程内未附角色原始 DCC 工程或可独立证明全部素材再分发权的文件，公开发行前请核实对应授权。

