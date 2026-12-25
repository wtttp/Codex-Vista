# <img src="assets/Vista-Horizon.svg" width="36" alt=""> Codex Vista（Codex 视界）

**Windows 版 Codex 的对话外观控件。** 点击聊天区右侧的「暮色」图标，即可调整正文和输入框宽度、分别设置正文和代码的字体与字号，以及自定义背景图片。这个非官方工具通过启动时的匿名管道工作，不修改 Codex 安装包，不打开 TCP 调试端口。

Unofficial Windows companion for Codex Desktop. Adjust chat width, set separate fonts and sizes for text and code, and choose a local wallpaper. [English setup](#english-setup)

## 快速开始

1. 在 Windows x64 上安装官方 Microsoft Store 版客户端，先正常登录一次。保存工作，等任务完成后从托盘完全退出客户端。
2. [下载 Codex-Vista.exe](https://github.com/wtttp/Codex-Vista/releases/download/v1.1.0/Codex-Vista.exe) 并放到固定目录。这个非官方启动器没有代码签名，请核对发布页上的 SHA-256。无需管理员权限。
3. 双击 EXE，核对检测到的客户端路径、版本和运行环境。启动器会查找 Codex 缓存和 Program Files 下的 Node.js 22+。如果未找到，可安装 [Node.js 24](https://nodejs.org/) 后重新检测。EXE 使用系统自带的 Windows PowerShell 和 .NET Framework，无需单独安装 PowerShell 7。
4. 自动检测失败时，点击「手动选择 EXE」，在可信安装目录选择官方 ChatGPT.exe 或 Codex.exe。手动选择会检查商店包或 OpenAI 签名、产品名和配套资源。其他发行版兼容性仍需实测。不要选择命令行程序或来源不明的副本。
5. 点击「启动视界」，打开聊天并点击右侧暮色图标。连接后会记住选择。以后双击即可启动，按住 Shift 打开或传入 --setup 可重新配置。商店版建议使用自动检测，更新后会重新查找安装路径。
6. 停用时完全退出应用，再从官方入口启动。分享时只需发送发布页链接，无须发送个人配置目录。

## 从源码运行和构建

商店版也可以在安装 PowerShell 7 后双击 Codex-Vista.cmd。开发者可用 Windows PowerShell 运行 .\build.ps1 编译单文件启动器，使用系统 .NET Framework 4.x 编译器。构建时仅嵌入明确列出的运行模块、图标和许可证。启动后模块释放至 %LOCALAPPDATA%\Codex-WideView\runtime\1.1.0，选择记录位于同级设置目录中的 launcher.txt。使用 Codex-Vista.exe --check 检测环境，不启动客户端。退出码 0 表示检测通过，2 表示客户端未通过检查，3 表示缺少兼容的 Node.js。

## 控件

| 设置 | 行为 |
| --- | --- |
| 对话归属 | 对话名右侧显示 ChatGPT、ChatGPT · Work、Codex 或 Dot。Work 表示界面带有 Work 输入框或模式标记。使用工具或提高推理等级不会单独触发该标记。两种类型并排时，点击输入框查看该侧类型。空间有限时缩短或隐藏标签。 |
| 会话位置 | 单聊时根据侧栏唯一活动项的主机信息显示本地、云端会话、云端环境、SSH、WSL 或远程设备。侧栏隐藏、标记冲突、分屏或无法确认主机时省略。主机仅表示会话连接位置，无法据此确定每条命令实际在哪台电脑执行。 |
| 活动状态 | 根据客户端的活动标记和停止按钮显示处理中、待批准、待输入或出错。没有可靠信号时省略，不能据此断定任务已结束。打开输入框关联的位置菜单时，已选本地或已选云端代表菜单选择。云端画面只表示可见的云端电脑正在传输画面。 |
| 提问导航 | ChatGPT 和 Work 长对话左侧的短线对应已加载的提问。悬停可预览，点击可跳转。点放大镜按关键词查找，Enter 跳到首条匹配，Esc 关闭。上下箭头分别直达顶部和最新消息。客户端按需加载旧消息时，可先跳到顶部再查找。保留原生导航。 |
| 隐私 | 归属和状态识别只检查界面属性、控件和运行位置菜单。导航在悬停、键盘聚焦或打开目录时，在当前窗口读取已加载的用户提问用于预览和查找。视界不向外发送提问或搜索词，也不将其写入配置或日志。 |
| Dot 聊天 | 主聊天区的消息列表、输入框、字体和背景沿用现有设置。普通消息页和浮动预览不在适配范围内。 |
| 对话宽度 | 30%–100%，初始 61%。按可用区域计算，正文和输入框一起调节。窄窗口优先保留 736 CSS 像素阅读宽度，空间不足时继续缩小。 |
| 字体与字号 | 正文和代码各自选择字体、字号（10–36 px），支持自定义本机字体名称。输入框跟随正文。可单独恢复默认，未安装的字体由系统回退。 |
| 恢复原宽 | 撤销宽度覆盖，不改变字体或侧栏。 |
| 本地背景 | 默认关闭。支持 JPG、PNG、WebP，最大 32 MiB。显示副本最长边为 3840 像素，过大的编码结果会被拒绝。 |
| 显示方式 | 铺满裁切、完整显示、拉伸、原尺寸、平铺，支持九宫格定位、透明度和模糊。透明度越高，图片越淡。 |
| 关闭与移除 | 关闭保留背景，移除清除本地副本。调整后稍等一秒再退出。 |

## 隐私与限制

- 启动器使用匿名管道连接它启动的客户端。调试协议有访问页面的权限，**只运行可信代码**。不要强制结束助手的 Node 进程，管道断开可能使 Codex 一同退出。
- 本工具不接入聊天数据库，不需要 API Key。显示控件会检查页面结构并临时应用样式。工具不上传图片。屏幕共享、截图可能展示你的背景。
- 为兼容旧版 Codex WideView，设置仍保存在 `%LOCALAPPDATA%\Codex-WideView`。其中 `fonts.json` 保存字体名称和字号，`width.txt` 是比例（0 代表原宽），`status.txt` 是进程号和状态，`wallpaper.json` 含未加密的 WebP 显示副本及背景参数。请勿分享这个目录。
- 支持范围为 Windows Store 软件包 `OpenAI.Codex_2p2nqsd0c76g0` 中的 `app\ChatGPT.exe` 。主窗口和独立聊天窗口共用宽度比例。切换聊天、打开新窗口或分屏时，正文与输入框会根据各自可用空间调整。界面以中文显示。客户端结构更新可能使控件失效，遇到问题请使用官方入口。此前的本地版本在 26.1215.4371.0 上试用，后续版本兼容性未保证。

## 测试和反馈

执行 `node verify-windows.mjs` 检查多窗口宽度同步、切换聊天、重载与分屏。执行 `node verify-background.mjs` 检查背景、字体、字号和基础宽度。脚本优先在 Windows 常见安装位置查找 Edge。如果找不到 Edge、启动失败、管道握手失败或没有可用的空白测试页，会自动尝试 Chrome。每次启动使用独立的临时配置。成功连接后只运行一次测试，断言失败或中途断开都不会换浏览器重试。

| 退出码 | 含义 |
| --- | --- |
| 0 | 功能测试通过。日志会显示实际使用的浏览器。 |
| 1 | 功能断言或测试代码失败。查看错误堆栈定位失败步骤。 |
| 2 | 测试环境故障，例如两个浏览器都不可用、管道中断或清理失败。 |

使用 `node --test test-browser.test.mjs` 可单独检查回退与错误分类，无需浏览器。完整回归测试使用构造的页面和临时图片，覆盖宽度、字体、字号、侧栏、控件、背景、切换聊天、分屏、重载和移除。测试不启动真实 Codex，日常使用 Codex Vista 也不依赖 Edge 或 Chrome。

反馈请附 Windows 和 Codex 版本、复现步骤及脱敏截图。不要提交聊天内容、背景配置或账号凭据。

## English setup

Download Codex-Vista.exe from the v1.1.0 release for Windows x64. Verify its SHA-256 before running this unsigned launcher. Install the official Microsoft Store client and Node.js 22+ if the cached runtime is unavailable. Finish any tasks, exit the client completely, and open the launcher. Confirm the detected client or select a trusted official installation. Hold Shift when opening to reconfigure. The source-only CMD alternative requires PowerShell 7. To disable Vista, quit the client and start it from its official shortcut.

The helper uses a privileged debugging pipe. Only run trusted copies. Keep the helper running until Codex exits. For compatibility with previous versions, settings and an unencrypted wallpaper copy remain in `%LOCALAPPDATA%\Codex-WideView`. Client updates may break compatibility.

## 致谢与许可

[CodexPlusPlus 的宽度适配讨论](https://github.com/BigPizzaV3/CodexPlusPlus/issues/2258) 提供了布局兼容性方面的参考，背景交互设计受 [ClaudiaIDE](https://github.com/buchizo/ClaudiaIDE) 启发。本仓库独立实现，未包含上述项目的源码或素材。与 OpenAI 无隶属关系。

[MIT License](LICENSE)
