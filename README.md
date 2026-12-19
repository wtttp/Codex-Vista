# <img src="assets/Vista-Horizon.svg" width="36" alt=""> Codex Vista（Codex 视界）

**Windows 版 Codex 的对话外观控件。** 点击聊天区右侧的「暮色」图标，即可调整正文和输入框宽度、分别设置正文和代码的字体与字号，以及自定义背景图片。这个非官方工具通过启动时的匿名管道工作，不修改 Codex 安装包，不打开 TCP 调试端口。

Unofficial Windows companion for Codex Desktop. Adjust chat width, set separate fonts and sizes for text and code, and choose a local wallpaper. [English setup](#english-setup)

## 快速开始

1. 使用 Microsoft Store 版 Codex，先正常启动一次。需要 PowerShell 7 和 Node.js 22+（建议 24）。启动器优先查找 Codex 缓存中的运行环境，其次查找安装在 Program Files 下的 PowerShell 7 和 Node.js。无需 npm install。
2. [下载 v1.0.0 源码 ZIP](https://github.com/wtttp/Codex-Vista/archive/refs/tags/v1.0.0.zip)，解压到自己可写、可信的本地目录。检查源码后再运行。若组织策略禁止执行脚本，请遵循本机策略。
3. 等待其他任务完成，保存工作，从系统托盘**完全退出** Codex。只关窗口通常会保留后台进程。
4. 双击 `Codex-Vista.cmd`。打开已有对话，点右侧「暮色」图标。悬停时图标轻微放大并显示柔和光晕，可查看当前宽度。可以为这个文件创建名为「Codex 视界」的桌面快捷方式。在快捷方式的「属性 → 更改图标」中选择 `assets\Vista-Horizon.ico`，即可使用同款图标。升级时请将原快捷方式指向新版启动文件，保留原设置目录。普通版已运行时只会唤回原窗口。
5. 要停用，先正常退出 Codex，再从官方入口启动。无需还原安装文件。

## 控件

| 设置 | 行为 |
| --- | --- |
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
- 支持范围为 Windows Store 软件包 `OpenAI.Codex_2p2nqsd0c76g0` 中的 `app\ChatGPT.exe` 和单个聊天主窗口。界面以中文显示。客户端结构更新可能使控件失效，遇到问题请使用官方入口。此前的本地版本在 26.1215.4371.0 上试用，后续版本兼容性未保证。

## 测试和反馈

执行 `node verify-background.mjs` 运行浏览器回归测试。脚本优先在 Windows 常见安装位置查找 Edge。如果找不到 Edge、启动失败、管道握手失败或没有可用的空白测试页，会自动尝试 Chrome。每次启动使用独立的临时配置。成功连接后只运行一次测试，断言失败或中途断开都不会换浏览器重试。

| 退出码 | 含义 |
| --- | --- |
| 0 | 功能测试通过。日志会显示实际使用的浏览器。 |
| 1 | 功能断言或测试代码失败。查看错误堆栈定位失败步骤。 |
| 2 | 测试环境故障，例如两个浏览器都不可用、管道中断或清理失败。 |

使用 `node --test test-browser.test.mjs` 可单独检查回退与错误分类，无需浏览器。完整回归测试使用构造的页面和临时图片，覆盖宽度、字体、字号、侧栏、控件、背景、切换聊天、分屏、重载和移除。测试不启动真实 Codex，日常使用 Codex Vista 也不依赖 Edge 或 Chrome。

反馈请附 Windows 和 Codex 版本、复现步骤及脱敏截图。不要提交聊天内容、背景配置或账号凭据。

## English setup

Requires Microsoft Store Codex for Windows, PowerShell 7 and Node.js 22+ (24 recommended). Extract the source archive and review it. Finish active tasks, quit Codex from the tray and double-click `Codex-Vista.cmd`. Click the sunset icon at the right of a conversation. For the matching shortcut icon, choose assets/Vista-Horizon.ico in shortcut properties. Controls are in Chinese. Launch from the official shortcut after a full exit to disable Codex Vista.

The helper uses a privileged debugging pipe. Only run trusted copies. Keep the helper running until Codex exits. For compatibility with previous versions, settings and an unencrypted wallpaper copy remain in `%LOCALAPPDATA%\Codex-WideView`. Client updates may break compatibility.

## 致谢与许可

[CodexPlusPlus 的宽度适配讨论](https://github.com/BigPizzaV3/CodexPlusPlus/issues/2258) 提供了布局兼容性方面的参考，背景交互设计受 [ClaudiaIDE](https://github.com/buchizo/ClaudiaIDE) 启发。本仓库独立实现，未包含上述项目的源码或素材。与 OpenAI 无隶属关系。

[MIT License](LICENSE)
