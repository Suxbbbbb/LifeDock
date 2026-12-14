# LifeDock 0.5.3 — 系统化桌面与布局基础

## 本轮目标

0.5.3 不只是一次补丁集合。本轮将桌面布局数据从页面组件中抽离为独立领域模型，并为后续可扩展组件系统建立版本化持久化边界。

## 变更

- 新增 `src/features/canvas/canvasModel.ts`：集中定义画布卡片类型、默认布局、数据规范化、层级整理和序列化。
- 布局存储升级为 schema version 2 envelope；读取时兼容旧版数组格式，旧数据会在下一次保存时迁移。
- 对坐标、宽高、可见状态和 z-index 进行边界校验，忽略未知卡片并补齐缺失卡片。
- 增加保存布局名称长度限制、保留默认布局名称，并允许删除用户保存的布局。
- 层级编号达到阈值时统一压缩，避免长期使用后持续增长。
- 统一更新 npm、Tauri、Cargo 和 updater manifest 的版本号到 0.5.3。

## 数据与兼容性

- 不修改 SQLite schema，不迁移或删除用户数据库。
- 保留原有 localStorage key：`lifedock-canvas-v1` 与 `lifedock-layouts-v1`。
- 旧版数组数据可直接读取；新版使用 `{ schemaVersion, cards, savedAt }` 包装结构。
- updater 公钥和 endpoint 保持不变。`latest.json` 中的签名字段必须在 Windows 正式构建后替换为本次生成的 `.sig` 原文，当前仓库模板不能直接作为已签名发布物。

## Windows 发布验收

1. 使用原有 Tauri updater 私钥在 Windows 环境执行 `npm.cmd ci` 和 `npm.cmd run tauri build`。
2. 检查生成的 `LifeDock_0.5.3_x64-setup.exe` 与 `.sig`。
3. 将 `.sig` 原文填入 `latest.json`，上传安装包、签名和 `latest.json` 到 GitHub Release `v0.5.3`。
4. 从已安装的 0.5.0（或此前已支持 updater 的版本）检查更新，验证升级后旧布局仍能读取。
5. 验证保存、切换、删除布局，以及拖动/缩放组件后重启仍能恢复。

## 当前验证边界

本开发容器没有项目 node_modules，也没有可用的 Windows MSVC/Rust 桌面构建环境。源码语法与纯布局模型测试可在此处执行；完整 `tsc`、Vite 构建、Rust 编译、签名打包和 Windows 实机验收必须在 Windows 开发机完成。


## 后续桌面扩展增量（0.5.3 开发阶段）

- 新增 `canvasRegistry.ts`：集中登记内置桌面组件 ID、名称与能力元数据。
- 新增 `imageImport.ts`：本地图片解码与 WebP 压缩，限制原图大小、输出尺寸和数据体积。
- 桌面支持添加最多 12 张本地图片卡片；图片可拖动、缩放、隐藏、删除，并随布局保存/恢复。
- 图片数据以压缩后的 data URL 保存在本地布局中，不会删除或修改原始图片文件。
- 桌面工具栏增加独立强调色选择；设置页支持上传本地壁纸，同时保留原有 URL 壁纸方式。
- 画布 schema version 提升至 3；旧版布局仍会自动补齐默认组件并保留兼容。
- 本地存储增加容量保护，图片导入限制数量和序列化体积，避免无上限写入。


## 发布前代码加固（本轮）

- 图片导入仅接受 PNG、JPEG、WebP、GIF、BMP；拒绝空文件、SVG 等不必要的主动内容格式，并限制原图 12 MB、解码像素 4000 万、最长边 1600 px 和压缩结果约 1.2 MB。
- 读取旧画布时过滤重复/异常图片 ID、非受支持 data URL、超大图片载荷，最多恢复 12 张图片；保留旧版普通组件布局兼容。
- 自定义布局最多保存 10 套，序列化总量超过约 4 MB 时拒绝保存，避免重复嵌入图片造成 localStorage 配额耗尽。
- 画布和自定义布局写入 localStorage 时统一捕获配额异常并给出提示，不再产生未处理的 Promise/事件异常。
- 桌面强调色写入增加 HEX 格式校验；存储不可用时仍允许当前会话即时预览。

## 本轮验证

- App.tsx 与三个 canvas 功能模块通过 TypeScript transpile 语法检查。
- package.json、package-lock.json、Tauri 配置、capabilities 和 latest.json 均通过 JSON 解析。
- `npm run build` 已尝试，但当前执行环境的 `npm ci` 超时且依赖安装不完整，TypeScript 因缺少 React/Babel/ESTree 类型包而停止；不能据此宣称完整构建通过。
- Rust/Tauri Windows 安装包、updater 签名和自动更新链路仍需在 Windows 环境使用原有私钥完成。

## GitHub 发布提醒

- 保持 updater 公钥和 endpoint 不变。
- Windows 正式构建后，将真实 `.sig` 内容写入 `latest.json` 的 `signature` 字段；不得提交占位文本。
- 上传安装包、签名文件和已填写真实签名的 `latest.json` 到 `v0.5.3` Release。
- 发布前用现有安装版本执行一次检查更新与升级验收。
