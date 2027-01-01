# 裂境战线 · 给接手开发者

这是已有的 Three.js 网页 FPS，交接基线为 V23。先通读 `README.md`，在本工程内启动和测试，保留现有四模式、十六地图、五名战员与 12 席好友房。具体改动由用户下一条需求决定。

## 开发顺序

1. 解压后进入含 `package.json` 的 `Riftline-Studio` 目录，使用 Node.js 24，依次运行 `npm ci` 和 `npm run build` 还原 `dist/index.html`。
2. 运行 `npm run dev`，浏览器打开终端显示的本地网址。优先用默认地图「钢铁大动脉」复现需求。
3. 修改 `src/`。调整模型、音效或贴图时保留其来源和许可信息。构建输出会被重写。
4. 验收时运行 `npm test`、`npm run build` 和 `npm run test:browser`。已有 Chrome 或 Edge 即可跑本机冒烟测试。好友房脚本默认使用 Chrome。
5. 只做本地开发时不要发布。包内没有任何平台登录信息，正式发布由项目所有者授权。

## 已有联机方案

- 普通玩家通过浏览器创建好友房，完整链接的片段携带房间信息和临时密钥，打开即可加入。请避免在日志、截图和问题描述中记录完整邀请。
- 优先使用 WebRTC，PeerJS 负责主配对。独立配对和中继使用公共 WebSocket 服务。备用信令和游戏包由浏览器通过 Web Crypto 加密。房主判定命中，保持房主在线才能继续同一个好友房。
- 备用中继处理直连失败，实测可能超过 600 毫秒。对局内要区分本地开火反馈、房主执行开枪、服务端伤害确认。不要把预判效果记为已收到真实伤害。
- 上次同机 12 席弱网模拟的伤害确认中位数为 72 毫秒，P95 为 164 毫秒，300 发确认 300 发，其中 229 发低于 100 毫秒。另一组 1080p 房主与 11 个无渲染访客的模拟平均 164.9 FPS。这些数据不能代表异地真机。
- 交接版本包含带自动备用线路的源代码。国内站点的实际发布状态和本地版本分开核实。分享链接兼容旧版本，保留 V22 的普通房协议和 `?v=22` 标记是有意的。

## 复测方法

在本机启动 `npm start`，另开终端执行以下 PowerShell 命令。仅在需要测试联机时运行。脚本会访问公共配对或转发服务，实际测试需要允许联网。

```powershell
$env:FALLBACK23_RTC='direct'
node tests/live23.cjs http://127.0.0.1:4173/ fallback23direct
node tests/switch23.cjs http://127.0.0.1:4173/ fallback23switch
$env:FALLBACK23_RTC='peerjs'
node tests/live23.cjs http://127.0.0.1:4173/ fallback23backup
$env:FALLBACK23_RTC='absent'
node tests/live23.cjs http://127.0.0.1:4173/ fallback23relay
Remove-Item Env:FALLBACK23_RTC
```

- 测试顺序为正常直连、对局中故障切换、主配对被阻断、完全没有 WebRTC。结果和截图写到 `tests/`。
- `npm run test:seats` 和 `npm run test:wan` 读取 `dist/index.html`，在本机创建 12 个上下文。一次只运行一组，先构建成品。测试夹具依赖当前打包后的结构，改动构建方式后需要重新核对测试探针。
- 测试数据和脚本文件名中的数字是技术迭代记录。工程只提供一份当前客户端源码。
- 如需自有联机节点，执行 `npm run build:relay`、`npm ci --prefix regional`、`npm test --prefix regional`。阅读 `regional/README.md` 后再决定是否运行独立服务。

