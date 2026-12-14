# LifeDock 0.5.0 发布检查清单

## 本机签名构建

在 Windows Developer PowerShell 中进入项目目录。使用此前已经生成的同一把私钥（不要复制进项目）：

```powershell
$env:TAURI_SIGNING_PRIVATE_KEY = "$HOME\.tauri\lifedock.key"
$secure = Read-Host "请输入私钥密码" -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
  $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
}
finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
}
Remove-Variable secure, ptr
npm.cmd install
npm.cmd run tauri build
```

## 必须上传到 GitHub Release v0.5.0

在 `src-tauri\target\release\bundle\nsis\` 找到安装程序与更新签名文件。`createUpdaterArtifacts: true` 会为 NSIS 安装程序生成 updater 签名；请以本机实际生成的 `.exe.sig` 为准：

- `LifeDock_0.5.0_x64-setup.exe`
- `LifeDock_0.5.0_x64-setup.exe.sig`

将 `.sig` 文件的完整原始内容复制到 `latest.json` 的 `platforms.windows-x86_64.signature` 字段。不要对 `.sig` 内容做 Base64 解码，不要插入空格、删换行或自行重排。Tauri 要求该字段就是生成的 `.sig` 文件内容。

`latest.json` 的下载 URL：

```text
https://github.com/Suxbbbbb/LifeDock/releases/download/v0.5.0/LifeDock_0.5.0_x64-setup.exe
```

Release 附件：

1. `LifeDock_0.5.0_x64-setup.exe`
2. `LifeDock_0.5.0_x64-setup.exe.sig`
3. `latest.json`

Tag：`v0.5.0`。发布时不要勾选 Pre-release，并将其设为 Latest release。

## 自动更新验收

1. 在已经安装的 LifeDock 0.4.3 中打开「设置」。
2. 点击「检查更新」，确认出现 0.5.0。
3. 点击「下载并安装」，等待安装程序完成。
4. LifeDock 应自动重启；启动后检查设置页/底部版本号为 0.5.0。
5. 确认本地灵感、项目、便签、快捷入口仍然存在。

## 安全

- 绝不要把 `lifedock.key`、私钥密码或任何私密密钥文件上传到 GitHub。
- `.gitignore` 已忽略 `.env`、`*.key`、`*.pem`、`*.p12`。
- 不要修改已发布的 0.4.3 tag；0.5.0 使用新的 `v0.5.0` tag。


## 0.5.0 本地验收补充

- 项目空间：选择项目后拖入项目文件夹，或粘贴完整路径；确认项目类型识别、文件树刷新、折叠目录、编辑保存和未保存提醒。
- 安全边界：确认 `.git`、`node_modules`、`target`、`dist`、`.venv` 等目录被跳过；二进制/非 UTF-8/超过 2 MB 文件无法编辑；删除项目记录不会删除原目录。
- 独立桌面组件：将首页任一卡片拖出主窗口并停留约 750 ms；确认独立窗口出现，拖动/缩放后重启应用，确认位置与拆分状态恢复；在「管理组件」中放回主桌面。
- 主题：分别测试深色、浅色、跟随系统，并切换 Windows 系统主题；检查项目编辑器、文件树、输入框、设置面板和首页卡片。
- Windows：从已安装版本启动并打开网站收藏，确认不会弹出额外黑色控制台窗口。
