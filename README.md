# Pake UI

把任意网页变成一个轻量的桌面应用。Pake UI 是一个开源的桌面端，参照 [Pake 付费桌面端](https://pake.run/zh) 的用法重新实现：粘贴网址、挑选模板、调整窗口和广告过滤，点一下就能生成本机应用。终端用户不需要安装 Node.js、Rust 或任何编译工具。

> 本项目使用 [tw93/Pake](https://github.com/tw93/Pake) 的 GPL-3.0 运行时构建，按 GPL-3.0-or-later 分发。名称与商标归原作者所有，详见 [NOTICE.md](NOTICE.md)、[LICENSE](LICENSE)、[LICENSE-EXCEPTION](LICENSE-EXCEPTION) 和 [TRADEMARK.md](TRADEMARK.md)。

## 功能

| 能力 | 说明 |
| --- | --- |
| 网址生成应用 | 输入任意 http / https 网页，自动读取标题和网站图标 |
| 精选模板 | 内置 34 个社区模板（ChatGPT、Notion、微信读书等），图标随安装包离线提供，一键预填窗口与样式 |
| 应用图标 | 支持自定义本地图片、模板图标、网站图标；失败时自动生成字母图标 |
| 窗口设置 | 尺寸预设、宽高 / 最小尺寸、缩放、最大化、全屏、隐藏标题栏 / 边框、置顶 |
| 行为设置 | 托盘、关闭隐藏、开机启动、多窗口、多实例、记住上次地址、新窗口打开链接 |
| 广告与追踪拦截 | 内置 EasyList、EasyPrivacy、AdGuard Cookie 提示、EasyList China 规则，离线生效 |
| 定制样式 | 自定义 CSS / JS 注入，User-Agent、代理、下载目录、内部链接正则、激活快捷键 |
| 我的应用 | 打开、编辑、复制、在文件夹中显示、导出、更新运行时、卸载 |
| 导入 / 导出 | `.pake` 配置文件包含名称、网址、图标和全部设置，可批量迁移 |
| 运行时更新 | 应用与运行时分离，更新运行时不需要重新下载整个安装包 |
| 自动更新 | 启动时检查 GitHub Releases，顶栏出现「更新 x.y.z」后一键下载安装 |
| 安装体验 | 用户级安装，写入开始菜单快捷方式和系统“应用和功能”卸载项 |

付费版里的授权、支付和账号体系不属于开源范围；其余面向使用者的功能在这里都能找到对应实现。

## 它是怎么工作的

Pake 的运行时本身支持“模板 + 配置”的模式（Cargo feature `runtime-template`）。Pake UI 把这个模式做成桌面端：

1. 安装 Pake UI 时自带一份预编译运行时 `PakeRuntime.exe`（约 12 MB，来自上游 Pake 3.21.0）。
2. 创建应用时，把运行时复制到应用目录，写入 `pake-runtime/` 配置，并改写可执行文件的图标资源。
3. 生成的应用读取同一目录下的配置启动，不需要编译器，也不需要联网。

一个生成出来的应用长这样：

```
%LOCALAPPDATA%\Programs\Pake Apps\<应用名>\
├── <应用名>.exe                 # 复制并替换过图标的运行时
└── pake-runtime\
    ├── pake.json                # 窗口、托盘、广告过滤等全部设置
    ├── app.json                 # 标识符与产品名
    ├── custom.js                # 可选：自定义 CSS / JS 合成脚本
    ├── icon.png                 # 应用图标
    └── tray.png                 # 托盘图标
```

- 登录状态和浏览数据按标识符存放在 `%APPDATA%\<identifier>`，所以修改窗口设置或更新运行时时可以保留登录。
- 卸载会移除应用目录、开始菜单快捷方式和卸载注册表项；勾选“同时删除登录状态”才会清理浏览数据。
- 应用图标直接写入 PE 的图标资源（RT_ICON / RT_GROUP_ICON），运行时会从可执行文件重新读取标题栏和任务栏图标，所以不需要改运行时代码。

Pake UI 自己的数据保存在 `%APPDATA%\PakeUI\apps.json`，写入采用临时文件替换，损坏时保留 `apps.corrupt.json`。

## 开发

### 环境

- Node.js 20+ 与 pnpm 10+
- Rust stable
- Windows 10/11 + WebView2 Runtime + Visual Studio Build Tools（C++ 桌面开发）
- macOS / Linux 可运行 Pake UI 本体，但当前版本的“创建应用”只支持 Windows

```powershell
pnpm install
pnpm dev          # 浏览器预览界面（模拟数据）
pnpm tauri dev    # 启动桌面端
```

### 构建

```powershell
pnpm build:gallery   # 由 runtime-src/gallery 生成 src-tauri/resources/gallery.json
pnpm fetch:icons     # 把精选模板图标下载到 public/gallery 并生成 src/lib/gallery-icons.ts
pnpm build:runtime   # 重新编译运行时（runtime-template feature）
pnpm tauri build     # 构建 Pake UI 与 NSIS 安装包
```

- 运行时源码位于 `runtime-src/`（上游 Pake 源码裁剪，保留 `src-tauri`、`filters`、`gallery` 与许可证）。
- 安装包会携带 `src-tauri/resources/runtime/PakeRuntime.exe` 与 `version.json`；修改运行时后重新执行 `pnpm build:runtime`。
- 精选模板数据来自 `runtime-src/gallery/apps/*.json`，由 `scripts/build-gallery.mjs` 转成前端与后端共用的 `gallery.json`。

### 发布与自动更新

更新源固定为 `yixin8875/mypake` 的 GitHub Releases：

- `src-tauri/tauri.conf.json` 的 `plugins.updater.endpoints` 指向 `https://github.com/yixin8875/mypake/releases/latest/download/latest.json`，公钥也配置在同一个文件里。
- 签名私钥位于 `%USERPROFILE%\.pake-ui\updater.key`（由 `pnpm tauri signer generate -w ~/.pake-ui/updater.key` 生成），只能保存在本机和仓库 secret `TAURI_SIGNING_PRIVATE_KEY` 中。私钥丢失后，已经安装的旧版本将无法再收到更新。
- 本地打发布包时合并 [tauri.release.conf.json](src-tauri/tauri.release.conf.json)，才会生成带签名的更新产物：

```powershell
$env:TAURI_SIGNING_PRIVATE_KEY="$env:USERPROFILE\.pake-ui\updater.key"
pnpm tauri build --config src-tauri/tauri.release.conf.json
```

- 正式发布：同时修改 `package.json`、`src-tauri/Cargo.toml`、`src-tauri/tauri.conf.json` 三处版本号，提交后推送 `vX.Y.Z` 标签；`.github/workflows/release.yml` 会在 Windows runner 上构建、签名并发布 Release 与 `latest.json`，也可以手动触发 workflow。
- Release 需要是正式发布而不是草稿，`releases/latest/download/latest.json` 才能被应用读取。

### 目录

```
src/                    React 19 + Tailwind CSS v4 + Coss UI 桌面界面（中文）
src/lib/updates.ts      自动更新检查、下载与安装
public/gallery/         精选模板的本地图标（离线可用）
src-tauri/src/          Rust：创建 / 管理 / 导入导出 / 图标 / PE 图标改写
src-tauri/resources/    打包进安装包的运行时、版本信息与精选模板
runtime-src/            上游 Pake 运行时源码（GPL-3.0）
scripts/                模板、图标与运行时构建脚本
.github/workflows/      GitHub Actions：构建、签名并发布更新
```

## 隐私

Pake UI 不包含遥测和账号系统。创建应用时会请求目标网站的标题与图标；其余数据都留在本机。广告过滤规则随运行时离线打包，不会上传浏览记录。

## 已知限制

- 当前版本只支持在 Windows 上创建应用；macOS / Linux 的应用安装与图标处理尚未实现，界面会给出明确提示。
- 尚未内置浏览器扩展管理（付费版的部分模板依赖扩展增强）；现有的广告过滤通过运行时的内容拦截完成。
- `.pake` 是本项目自己的导出格式（`format: "pake-ui"`），与付费版的配置文件不通用。
- 安装包未做代码签名，首次运行可能出现 SmartScreen 提示。
- 自动更新只覆盖 Pake UI 本体；由它生成的应用仍通过“我的应用”里的运行时更新单独升级。
- 运行时与精选模板来自上游，升级方式为替换 `runtime-src/` 并重新构建。

## 许可

Pake UI 以 GPL-3.0-or-later 发布。运行时源码、广告过滤规则和精选模板来自 [tw93/Pake](https://github.com/tw93/Pake)，版权归原作者与贡献者所有。上游的附加条款见 [LICENSE-EXCEPTION](LICENSE-EXCEPTION)，名称与商标说明见 [TRADEMARK.md](TRADEMARK.md)。
