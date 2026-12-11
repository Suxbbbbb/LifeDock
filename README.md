# LifeDock 0.1.0 — 桌面框架试验版

这是 LifeDock 的第一个可运行骨架，目标是先验证：

- 一个完整主窗口
- 两个独立透明桌面组件（时钟、灵感便签）
- 系统托盘（显示 / 退出）
- SQLite 本地数据
- 主窗口和独立便签共享同一份数据

当前不是完整产品。项目、工具箱、主题设置等页面是功能占位，等你试用后再按反馈迭代。

## 1. 环境要求

Windows 10/11 64 位，安装：

1. Node.js 20 或更新 LTS
2. Rust stable（rustup）
3. Microsoft C++ Build Tools（MSVC）
4. WebView2 Runtime（Windows 11 通常已自带）

安装 Rust 后，确认终端能运行：

```powershell
node -v
npm -v
rustc --version
cargo --version
```

## 2. 启动开发版

在项目根目录打开 PowerShell：

```powershell
npm install
npm run tauri dev
```

首次启动需要下载并编译 Rust 依赖，可能需要几分钟。

## 3. 打包 Windows 安装程序

```powershell
npm run tauri build
```

成功后，安装包通常位于：

`src-tauri/target/release/bundle/nsis/`

## 4. 当前功能

- 主窗口：Home、Projects、Ideas、Toolbox、Settings 导航。
- Home：展示桌面组件入口和最近灵感。
- 时钟组件：独立透明置顶窗口。
- 灵感便签：独立透明窗口，保存内容到 SQLite；保存后通过事件通知主窗口刷新。
- Ideas 页面：查看和新增本地灵感。
- 系统托盘：显示 LifeDock、退出 LifeDock。
- 主窗口右上角的隐藏按钮：隐藏主窗口，托盘仍然运行。

## 5. 数据位置

数据库使用 Tauri 的应用数据目录，文件名为 `lifedock.db`。在 Windows 上通常位于：

`%APPDATA%\\com.lifedock.desktop\\lifedock.db`

具体位置以系统实际返回的 app_data_dir 为准。

## 6. 已知限制

- 当前只验证 Windows 桌面端，不承诺 macOS/Linux。
- 桌面组件的位置目前是配置中的初始坐标，尚未实现拖动位置持久化。
- 组件窗口透明效果和阴影会受到 Windows 合成器影响。
- 全局快捷键、多显示器布局恢复、主题编辑器、项目管理尚未实现。
- 当前 Google Fonts 仅用于视觉预览；离线时会回退到系统字体。
- 这是开发骨架，尚未经过你的 Windows 环境实机验证。

## 7. 试用时请重点反馈

1. 主窗口是否能正常启动、显示和隐藏？
2. 时钟、灵感便签能否独立弹出？
3. 便签保存后，主窗口“最近灵感”是否能看到？
4. 透明窗口是否有黑边、白边、闪烁或点击问题？
5. 你希望桌面组件能否自由拖动、缩放、吸附到屏幕边缘？
6. 你最想优先增加哪一个真实功能？

## 8. 技术结构

- React：界面与组件
- Tauri 2：窗口、托盘和桌面集成
- Rust：系统层命令
- SQLite：本地持久化


## 9. Windows 修复说明（0.1.1）

- 已补齐 `src-tauri/icons/icon.ico`，用于 Windows 资源文件生成。
- Vite 文件监视已忽略 `src-tauri/target`，避免监视 Rust 编译产物。
- 如果 PowerShell 禁止执行 `npm.ps1`，可使用 `npm.cmd`：

```powershell
npm.cmd install
npm.cmd run tauri dev
```

## LifeDock 0.2.0 更新

### 窗口与桌面组件
- 主窗口标题栏支持拖动窗口；双击标题栏空白区域可最大化/还原。
- 主窗口增加最小化、最大化/还原、隐藏按钮。
- 时钟与便签组件采用紧凑布局，标题栏可拖动窗口。
- 时钟和便签窗口均允许调整大小；便签会读取最近一条灵感作为编辑起点。

### 项目空间
- 新增 SQLite 项目表，首次启动时自动创建，不影响已有灵感数据。
- 支持创建、编辑、删除项目，并保存名称、描述和更新时间。
- 首页显示最近项目。
- 顶部搜索框可筛选项目和灵感内容。

### 启动
在 Windows Developer PowerShell 中进入项目目录后执行：

```powershell
npm.cmd install
npm.cmd run tauri dev
```

注意：本版本提供源码，尚未在用户的 Windows 电脑上实机验证。若遇到编译错误，请提供完整终端截图。


## LifeDock 0.3.0 — 桌面便签、主题与快捷入口

### 新增功能
- 灵感可以创建为独立桌面便签窗口；支持多开、拖动、调整大小、置顶/取消置顶和自动保存。
- 便签窗口位置、尺寸与置顶状态保存在本地 SQLite。
- 设置页支持多套强调色预设和自定义颜色。
- 工具箱支持将 Windows `.lnk`、`.url`、`.exe` 或文件夹拖入，之后点击快捷入口打开。文件本身不会被复制。

### 启动
在 Windows Developer PowerShell 中进入 `LifeDock` 目录：

```powershell
npm.cmd install
npm.cmd run tauri dev
```

说明：桌面便签和快捷入口需要在 Tauri 桌面应用中使用；浏览器预览不具备原生窗口和本地文件启动能力。快捷入口只接受 `.lnk`、`.url`、`.exe` 和文件夹。


### 0.3.0 使用说明

**桌面便签**
1. 进入「灵感收藏」，点击任意灵感卡片上的「贴到桌面」，或点击「新建桌面便签」。
2. 便签顶部空白区域可拖动；窗口边缘可调整大小。
3. 右上角图钉按钮可切换置顶；关闭按钮会隐藏便签，不会删除内容。
4. 在「桌面便签」列表中可重新打开或删除便签。已有便签会在 LifeDock 启动时恢复。
5. 从灵感卡片创建的便签与原灵感保持内容同步。

**主题颜色**
进入「设置」，选择预设强调色或使用颜色选择器自定义。设置会保存在本机。

**拖入快捷方式**
进入「工具箱 / 快捷入口」，将 Windows 桌面或文件夹中的 `.lnk`、`.url`、`.exe` 或文件夹拖入 LifeDock 窗口。LifeDock 只保存路径，不复制文件；点击卡片即可通过 Windows 打开。若原文件被移动或删除，快捷入口将提示目标不存在。


## 0.4.0 更新

- 全局深色、浅色、跟随系统三种外观模式，强调色继续可自定义。
- 新增网站收藏页，可收藏常用 HTTP/HTTPS 网站，并在 LifeDock 独立网页窗口中打开；可添加 ChatGPT。
- 快捷入口现在支持拖入普通文件、程序、快捷方式和文件夹，以图标卡片展示并支持名称/路径搜索。
- 文件卡片增加“打开所在文件夹”操作；不会复制或移动原文件，只保存本地路径。
- 桌面便签增加独立颜色选择，不影响全局主题。
- 首页增加低存在感的轮换温馨提示。

### 网站窗口说明

网站在 LifeDock 自己的 WebView 窗口中打开，不嵌入主界面内容区。首次打开 ChatGPT 时可能需要在该窗口内登录；这不会自动读取 Chrome/Edge 的登录会话。只允许添加 HTTP/HTTPS 地址。


## LifeDock 0.4.1 — 便签与网站窗口修复

- 便签右上角的 X 现在会真正关闭便签窗口，但保留便签内容；在主窗口的灵感收藏列表中可重新打开。
- 便签窗口新增独立删除按钮，删除前会二次确认；主窗口列表也可删除。
- 新增 `is_open` 数据字段并自动迁移旧数据库，启动时只恢复上次仍处于打开状态的便签。旧便签内容、颜色、位置和尺寸不会被清空。
- 网站窗口创建失败时，会显示明确状态并尝试交给 Windows 默认浏览器打开。网站窗口不获得 LifeDock 本地窗口的 IPC 权限，避免把本地能力暴露给远程网页。

升级运行：解压到新目录后执行 `npm.cmd install`、`npm.cmd run tauri dev`。数据库仍使用原来的应用数据目录。


## LifeDock 0.4.2 修复说明

- 便签关闭改为隐藏窗口，记录保留，可从主界面重新打开。
- 便签删除以 SQLite 记录删除为准；窗口销毁失败不再让删除操作整体报错。便签窗口自身删除成功后会销毁当前窗口。
- 便签标题栏改用 Tauri 原生拖动区域，避免自定义鼠标拖动与原生拖动重复触发。
- 网站链接改为调用 Windows 默认浏览器打开，避免远程 WebView 创建成功但页面白屏；会使用用户默认浏览器的登录状态。

### 自动更新说明
当前版本尚未启用真正的在线自动更新。Tauri 更新器必须配置发布地址、公钥，并由发布者使用对应私钥签署安装包。请勿把私钥放进源码或发给他人。配置发布仓库和签名密钥后，才能安全启用“检查更新 / 下载并安装”。


## LifeDock 0.4.3 — 自动更新基础设施

- 集成 Tauri 2 updater 插件与设置页的“检查更新 / 下载并安装”。
- 使用 GitHub Releases 的 `latest.json` 静态更新清单。
- 更新包必须由与配置公钥配对的私钥签名；私钥不得提交到仓库。
- Windows 更新采用 passive 安装模式。

### 发布前配置

1. 将本机私钥保存在安全位置，并通过环境变量 `TAURI_SIGNING_PRIVATE_KEY` 指向私钥文件；密码通过 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` 提供。不要把这两个值写入源码或提交到 Git。
2. 在 `src-tauri` 配置 `createUpdaterArtifacts: true` 已启用。执行 `npm.cmd install` 后构建：`npm.cmd run tauri build`。
3. 将生成的 NSIS updater ZIP 与对应 `.sig` 上传到 GitHub Release，并发布 `latest.json`。更新清单必须包含真实版本号、下载 URL 和 `.sig` 文件的完整签名文本。
4. 当前更新端点为 `https://github.com/Suxbbbb/LifeDock/releases/latest/download/latest.json`。

首次启用 updater 的 0.4.3 仍需作为完整安装包安装一次；此前的 0.4.2 不包含更新插件，无法通过应用内更新升级到 0.4.3。
