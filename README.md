# ChiliChill Codex Skin

ChiliChill《方街》主题的 Codex Desktop 交互皮肤。它保留 Codex 原生侧边栏、项目选择、任务列表、建议卡片和输入框，通过本机 CDP 注入背景、标识、厚嘴唇成员形象和动效。

> 非 ChiliChill、OpenAI 或 Codex 官方项目。目前的可复现发行包仅支持 macOS。

![ChiliChill 方街主题背景](studio-theme-v1/background.jpg)

## 基于 Codex Dream Skin 开发

本项目基于 [Fei-Away/Codex-Dream-Skin](https://github.com/Fei-Away/Codex-Dream-Skin) 与其 `codex-dream-skin-studio` skill 开发。

- 固定上游提交：`3af1d6d62f3a0388cc640d2f497ac3100998938e`
- 上游 macOS Studio 版本：`1.2.0`
- 上游许可证：MIT
- 上游运行时已完整收录在 [`runtime/codex-dream-skin-studio/`](runtime/codex-dream-skin-studio/)

ChiliChill 版新增了独立主题预设、CSS 覆盖层、一键安装入口和发行验证脚本。上游许可证与第三方说明见 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)。

## 系统要求

- macOS（Apple Silicon 或 Intel）
- 官方 Codex Desktop；当前 macOS 安装包的 bundle id 为 `com.openai.codex`
- Codex 至少启动过一次，以生成 `~/.codex/config.toml`
- 安装时完全退出 Codex（`Command + Q`）
- Git（仅 clone 仓库时需要）

无需额外安装 Node.js。运行时会校验并使用官方 Codex 应用内置的已签名 Node.js。

## 从零安装

### 1. clone

```bash
git clone https://github.com/Maropion03/chilichill-codex-skin.git
cd chilichill-codex-skin
```

### 2. 准备 Codex

1. 至少正常启动一次 Codex。
2. 按 `Command + Q` 完全退出。

### 3. 安装并启动

在 Finder 中双击 **`Install ChiliChill Codex Skin.command`**，或在终端执行：

```bash
./Install\ ChiliChill\ Codex\ Skin.command
```

脚本会自动：

1. 安装固定版本的 Codex Dream Skin Studio 运行时。
2. 校验官方 Codex 应用、签名和内置 Node.js。
3. 备份并安全调整 Codex 主题配置。
4. 注册并切换 `ChiliChill · 方街` 预设。
5. 通过 `127.0.0.1:9341` 启动本机 CDP 注入器。
6. 在桌面生成 **`ChiliChill Codex Skin.command`** 启动器。
7. 注册用户级启动恢复代理，检测从官方图标启动后丢失皮肤入口的情况。

## 以后如何启动

请使用桌面的 **`ChiliChill Codex Skin.command`**，或仓库中的：

```bash
./Start\ ChiliChill\ Codex\ Skin.command
```

如果你直接点击官方 Codex 图标，恢复代理会检测到本次进程没有皮肤所需的本地调试端口，并只针对该进程提示一次“重启并应用”。只有你在系统对话框中确认后才会重启 Codex；正常退出 Codex 不会被自动重新拉起。

恢复代理位于：

```text
~/Library/LaunchAgents/com.openai.codex-dream-skin-studio.startup-recovery.plist
```

它每 10 秒执行一次轻量状态检查，不修改官方 App、`app.asar` 或代码签名。连续 30 秒无法连接 Codex 的孤立 injector 会自行退出，避免后台长期轮询和刷日志。

直接点击原生 Codex 图标不会携带 CDP 启动参数，因此可能显示默认界面。

## 验证安装

保持带皮肤的 Codex 正在运行，然后双击 **`Verify ChiliChill Codex Skin.command`**，或执行：

```bash
./Verify\ ChiliChill\ Codex\ Skin.command
```

验证通过需同时满足：

- 能识别原生侧边栏和输入框。
- 装饰层不接收鼠标事件。
- 页面无横向溢出。
- 首页保留真实标题、项目选择和建议卡片。
- 当前注入主题为 `preset-chilichill-square-street`。

## 恢复官方界面

```bash
./Restore\ Official\ Codex.command
```

恢复脚本会卸载启动恢复代理、停止已记录的注入器、撤销皮肤配置并以官方模式重启 Codex。它不会删除任务、对话、登录状态或官方应用。

## 发行自检

维护者在提交发行版前执行：

```bash
./scripts/check-release.sh
```

该命令会检查入口脚本、主题包、覆盖层加载、payload 合法性，并运行上游 Studio 测试。

## 已验证环境

- macOS
- Codex Desktop `26.715.31925`
- Codex Dream Skin Studio `1.2.0`
- 视口宽度 `900 / 1000 / 1024 / 1120 / 1512px`
- 上游发行测试与 ChiliChill payload 检查

Codex 升级后 DOM 结构可能变化。如果出现图层错位或控件不可见，先运行验证脚本，不要盲目放宽选择器范围。

## 安全边界

- 不修改官方 `.app`、`app.asar` 或应用签名。
- CDP 仅绑定到本机回环地址，不要将端口转发到局域网或公网。
- 装饰层使用 `pointer-events: none`，原生控件保持可交互。
- 只有 PID、命令路径和启动时间与状态记录一致时，恢复脚本才会停止注入器。

## 素材与权利

本项目的软件许可不自动授予 ChiliChill 名称、Logo、成员形象、演出或专辑美术的再分发权。这些素材的权利归原权利人所有，详见 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)。

## HTML 原型

仓库仍保留了早期独立 HTML 原型：

```bash
python3 -m http.server 4173
```

访问 `http://127.0.0.1:4173/`。HTML 原型不代表已安装到 Codex，真实皮肤请使用上面的 macOS 安装入口。
