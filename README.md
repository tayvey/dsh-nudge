# dsh-nudge

dsh-nudge 是一款 DeepSeek Harness（dsh）插件。当任务完成、等待审批、需要回答问题或执行异常时，插件可以播放提示音并发送 Windows 通知。

在 **设置 → 开发提醒** 中，可以为每类事件分别开关提示音和 Windows 通知。设置由 dsh 保存在当前配置中，下一次提醒就会使用新值。

| 提醒类型 | 触发时机 | 提示音默认值 | Windows 通知默认值 |
| --- | --- | --- | --- |
| 完成 | 普通会话回复结束并回到空闲，或显式目标完成 | 开 | 开 |
| 审批 | 操作授权、电脑操作授权、计划审阅 | 开 | 开 |
| 提问 | 等待回答问题或选择选项 | 开 | 开 |
| 异常 | 执行报错、受阻、达到输出上限，或目标受阻 | 开 | 开 |

**四类共用一种提示音**，初始音量为 60%，可调范围为 0% 至 100%。插件把 Windows 通知自带的声音设为静音。比如关闭「审批」提示音、保留「审批」Windows 通知，审批时就只会弹窗。共享音量调至 0% 不会关闭任何弹窗，也不会改动系统音量。

## 安装

本版本按 DeepSeek Harness `0.3.0-rc.2` 的插件接口开发。通知由运行 dsh 宿主的电脑发出。插件使用 Windows PowerShell 5.1，在 WSL 下需要能调用 `powershell.exe`。仅从 Windows 浏览器访问远程 Linux 服务器时，远程宿主无法直接向本机发送 Windows 通知。

### 从 GitHub 安装

在 dsh 插件安装入口粘贴以下地址，即可从 [GitHub 公开仓库](https://github.com/tayvey/dsh-nudge) 的 `main` 分支安装，无需配置 SSH 密钥。

```text
github:tayvey/dsh-nudge#main
```

仓库已包含编译好的 `lib/`，安装时无需本地编译。请确保运行 dsh 的环境能调用 Git 并访问 GitHub。若使用 Windows 桌面版，请在 Windows 中安装 Git，安装后重启 dsh。

启用插件后，进入 **设置 → 开发提醒**。想固定到某次提交时，可把 `#main` 换成 `#` 加完整提交哈希。发布版本标签后也可以使用对应的标签名。

也可以从命令行安装，按需把 `desktop` 换成实际的 profile 名称。

```powershell
dsh plugin --profile desktop add "github:tayvey/dsh-nudge#main"
```

### 从本地目录安装

1. 解压 `dsh-nudge-0.1.0.zip` 到 Windows 的固定目录，例如 `C:\Plugins\dsh-nudge`。确保该目录直接包含 `package.json`、`cordis.patch.yml` 和 `lib`。
2. 在 dsh 的插件安装入口填入这个文件夹的绝对路径。使用本地目录安装时请保留该目录。若界面提示需要重启，请按提示操作。
3. 启用插件后，进入 **设置 → 开发提醒**。每行两个开关，底部是共享的音量滑块。

### 从 TGZ 包安装

也可以安装已构建的 tgz 包。在保存该文件的目录执行下面的命令，按需把 `desktop` 换成实际的 profile 名称。使用此方式需要本机可以运行 `dsh` 和 `pnpm`。

```powershell
dsh plugin --profile desktop add ./dsh-nudge-0.1.0.tgz
```

卸载时使用相同的 profile。

```powershell
dsh plugin --profile desktop remove dsh-nudge
```

## 提醒规则

- 审批和提问持续 0.5 秒后才提醒。立即自动处理或在此之前撤回的请求保持静默。同一组问题只响一次，普通回复中带问号的文字不会触发提问提醒。
- 普通回复结束后等待 0.8 秒，期间继续执行就取消这次完成提醒。空轮次、手动中止、恢复标记和子智能体的执行结果保持静默。子智能体发出的人工请求仍可提醒。
- 普通完成提示表示本轮回复结束，后台进程可能还在运行。显式目标的中间轮次会被过滤。插件不单独提醒后台任务、单次工具报错或自动重试。
- 弹窗只展示工作目录末级名称和简短状态，不展示问题、回复或命令正文。若只听到声音，请检查 Windows 的通知设置和免打扰状态。通知优先使用 DSH NEXT 或 DSH 的开始菜单标识，找不到时使用 Windows PowerShell。

## 从源码开发

使用 Node.js 24 和 npm。发布包已包含宿主与前端构建产物。以下命令只在项目内构建、模拟事件和设置界面，或生成本地压缩包。

```sh
npm ci
npm test
npm pack
```

`npm test` 会先重新构建。修改源码后请将更新的 `lib/` 一起提交，以便直接从 Git 安装。

`src/monitor.ts` 监听会话事件，`src/index.ts` 声明实时配置，`src/client.tsx` 注册设置页，`src/windows.ts` 生成提示音并发送静音弹窗。

## 许可证

本项目采用 [MIT 许可证](./LICENSE)。Copyright (c) 2026 tayvey.
