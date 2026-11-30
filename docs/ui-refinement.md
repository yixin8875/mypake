# 界面精修方案

对照对象：付费版 Pake 桌面端（原版）与当前 Pane 创建页。
结论：**不需要整体缩小**。搜索框、字号、边距按窗口宽度归一化后与原版相差不到 10%；“大一圈、不精致”的观感主要来自三件事：

1. 图标被撑满：透明 logo 以 `object-cover` 铺满 96px 容器，视觉体积比原版大 30% 左右；部分素材本身只有 16–180px，放大后发虚。
2. 头部信息过多：原版是「品牌 + 一个状态胶囊 + 一个更新胶囊」，我们常驻两个绿色胶囊（本地运行、运行时版本），头部更高更吵。
3. 窗口比例偏宽：默认 920×1000，原版约 780×1244；同样是 5 列，我们的单元格更宽、留白更多，界面显得空而大。

---

## 一、诊断依据

### 1. 截图尺度不同，不能直接比像素

| | 原版截图 | 当前截图 |
| --- | --- | --- |
| 像素尺寸 | 780×1244 | 1144×1547（150% 缩放，约 763×1031 逻辑像素） |
| 内容左右边距 | 36px（4.6% 窗宽） | 32 逻辑像素（4.2% 窗宽） |
| 搜索框高度 | 57px（7.3% 窗宽） | 48 逻辑像素（6.3% 窗宽） |

当前窗口恰好接近最小宽度 760，所以控件并不比原版大；两张图并排时“我们大一圈”，一半来自 150% 缩放，一半来自下面这些结构问题。

### 2. 图标是最大的精致度缺口

- `src/components/ui/avatar.tsx:33` 的 `AvatarImage` 固定 `object-cover`，透明背景 logo（ChatGPT、X、GitHub、Notion）会顶到容器边缘；原版 logo 四周留白约 18–20%。
- 低分辨率素材在 96px 容器里被放大：

| 文件 | 实际尺寸 | 建议 |
| --- | --- | --- |
| `public/gallery/claude.ico` | 16×16 | 换成 ≥512px PNG（当前显示为模糊的 “AI”） |
| `devdocs.png` | 160×160 | 换成 ≥512px |
| `music-for-programming.png` | 128×128 | 换成 ≥512px |
| `weread.png` | 152×152 | 换成 ≥512px |
| `github.png` | 180×180 | 换成 ≥512px |
| `xiaohongshu.png` | 180×180 | 换成 ≥512px |

- 满铺品牌图（Discord、Instagram、微信、小红书等）与透明 logo 混用同一套渲染，圆角、留白、描边不一致。

### 3. 头部比原版重

- `TopBar.tsx` 品牌 30px / 700，原版约 28px / 600。
- 「运行时 3.21.0」常驻胶囊属于开发者信息，原版不显示；它把品牌行撑宽，和「更新」胶囊抢注意力。
- 分段控件用 `size="lg"`（桌面 34px 高），原版更矮。
- 头部整体高度约 80px，原版约 64px。

### 4. 间距节奏松散

- 网格单元格 `py-3` + 行距 `gap-y-6`，单行实际高约 172px，首屏少一行。
- 搜索与分类条 `mt-4 / mb-4`，分类条与网格之间没有额外呼吸。
- 图标与标签 8px，标签 14px/20px 行高；原版更紧。

### 5. 窗口与内容宽度

- 默认窗口 920×1000（`src-tauri/tauri.conf.json:17-20`），内容列 `max-w-[860px] px-8`，实际内容 796px。
- 原版内容列约 708px。内容越宽，5 列单元格越大，图标占比越小，观感越“空”。

---

## 二、修复目标

- 头部高度 80 → 64，首屏信息层级变成「品牌 > 搜索 > 模板」，不再有开发者信息抢位。
- 图标视觉体积回到原版比例：容器 96，logo 内缩至 60–64；全部素材在 2× 屏下清晰。
- 单行高度 172 → 约 156，同样窗口高度多显示一行。
- 内容宽度与窗口比例接近原版；5 列网格的图标占比约 65%。
- 不改变任何功能、数据格式与交互流程。

---

## 三、改动清单

### P0-1 图标体系（收益最大）

新增 `src/components/GalleryTile.tsx`：

- 外层 96×96，圆角 22，白底（`bg-card`），`border border-black/6`，`shadow-xs/5`。
- 透明 logo 走 `object-contain`，内边距 16（logo 实际约 64）。
- 不透明方形素材（`.jpg`、`.ico`、边缘不透明的 PNG）走 `object-cover`，视为满铺品牌图。
- 不做双圆角：满铺图不再套额外的白边。

`src/lib/gallery-icons.ts` 由 `scripts/fetch-gallery-icons.mjs` 生成，增加每张图的 `fit` 字段（`contain | cover`）：构建时读取四角像素，四角透明 → `contain`，否则 → `cover`。前端只消费生成结果，不在运行时探测。

素材替换（P0 必做）：`claude`、`devdocs`、`music-for-programming`、`weread`、`github`、`xiaohongshu` 换 ≥512px 官方图；优先 PNG，保留现有文件名或在映射里改名。商标使用沿用现状，不新增来源。

`src/components/Common.tsx` 的 `AppIcon` 增加可选 `fit`、`padding` 参数，默认行为不变，“我的应用”列表不受影响。

验收：任取 8 个图标，150% 缩放下无锯齿；透明 logo 四周留白一致；圆角一致。

### P0-2 头部瘦身（`src/components/TopBar.tsx`）

| 项目 | 现在 | 改为 |
| --- | --- | --- |
| 品牌 | 30px / 700 | 28px / 600 |
| 运行时胶囊 | 常驻绿色胶囊 | 删除，只在「更多 → 关于」显示 |
| 状态胶囊 | h-7、13px、px-3、圆点 6 | h-[22px]、12px、px-2.5、圆点 5 |
| 更新胶囊 | h-7、13px、px-3 | h-[22px]、12px、px-2.5 |
| 分段控件 | `size="lg"` | `size="default"`（桌面 30px 高） |
| 副标题 | 14px / 20 | 13px / 18 |
| 头部上边距 | pt-6 | pt-5 |
| 品牌与副标题 | gap-1 | gap-0.5 |

右侧控件与品牌基线垂直居中；窗口窄于 720 时允许换行，不压缩控件。

### P0-3 搜索与分类（`src/components/CreatePage.tsx`）

| 项目 | 现在 | 改为 |
| --- | --- | --- |
| 搜索高度 | 48px | 48px（保持） |
| 搜索文字 | 15px | 14px |
| 左侧图标 | 18px | 16px |
| 左内边距 | 44px | 40px |
| 右侧创建按钮 | 32px | 30px |
| 搜索上边距 | mt-5 | mt-4 |
| 分类高度 | 32px | 28px |
| 分类文字 | 14px | 13px |
| 分类内边距 | px-3.5 | px-3 |
| 分类间距 | gap-1.5 | gap-2 |
| 分类与搜索 | mt-4 | mt-3 |
| 分类与网格 | mb-4 | mb-5 |

### P0-4 网格与标签

| 项目 | 现在 | 改为 |
| --- | --- | --- |
| 图标容器 | 96 / 圆角 24 / 满铺 | 96 / 圆角 22 / contain 内缩 |
| 单元格内边距 | px-2 py-3 | px-1 py-2 |
| 图标与标签 | gap-2 | gap-1.5 |
| 标签 | 14px / 20 | 13px / 16 |
| 行距 | gap-y-6 | gap-y-5 |
| 列数 | 4（<640）/ 5 | 固定 5（最小窗宽 760 已保证空间） |
| hover 圆角 | 16 | 14 |

单行高度：8 + 96 + 6 + 16 + 8 + 20 ≈ 154（原 172）。

### P0-5 窗口与内容宽度（需你拍板）

推荐：

- `src-tauri/tauri.conf.json`：920×1000 → **820×1120**，最小尺寸 760×620 不变。
- `src/App.tsx:281`、`TopBar.tsx:70`：`max-w-[860px]` → `max-w-[800px]`，`px-8` 保持；内容 736px，左右边距约 42px（5.1% 窗宽），接近原版 4.6%。

备选：保持 920×1000，只把内容列改成 800；窗口两侧留白会偏大（约 92px），不如推荐方案紧凑。

### P1 圆角与描边令牌

| 元素 | 值 |
| --- | --- |
| 输入框 | 12 |
| 图标容器 | 22 |
| 卡片 / 对话框 | 16 |
| 按钮 / 菜单项 | 8–10 |
| 胶囊 | full |

图标描边从 `border-border/60` 改为 `border-black/6`，阴影统一 `shadow-xs/5`；焦点环统一 `ring-2 ring-offset-1`。

### P1 细节

- 分类条与网格之间保持 20px，网格底部留白 `pb-20` 不变。
- 网格 hover 背景 `bg-accent/60` 保持，半径跟随单元格 14。
- 标签超长仍用 `truncate`，不改两行。

---

## 四、不改什么

- 配色（近白底 + 绿色状态）与字体族保持不变。
- “我的应用”、编辑器、导入流程本轮只同步圆角和间距，不重排结构。
- 分类筛选、搜索、URL 识别、hover 反馈等交互不变。
- 自动更新、打包与发布流程不变。

---

## 五、验收

1. 在 820×1120 窗口下与原版并排截图：头部高度、搜索框上沿、首行图标上沿、行距偏差 ≤ 2px。
2. 5 列图标在 100% 与 150% 缩放下都清晰；透明 logo 不贴边；满铺图标无双重圆角。
3. 首屏可见行数比现在多 1 行。
4. `pnpm build` 通过；`pnpm tauri build` 通过；无新增运行时依赖。
5. 浏览器 `pnpm dev` 与原版肉眼对照，不再出现“我们大一圈”的第一印象。

---

## 六、实施顺序与影响面

1. 素材替换 + `GalleryTile` + 生成脚本（`scripts/fetch-gallery-icons.mjs`、`public/gallery/*`）
2. 头部瘦身（`TopBar.tsx`）
3. 搜索 / 分类 / 网格（`CreatePage.tsx`）
4. 圆角与描边（`Common.tsx`、`avatar.tsx` 调用处）
5. 窗口与内容宽度（`tauri.conf.json`、`App.tsx`）
6. 对照截图微调，补一张“我的应用”页一致性

改动文件：`TopBar.tsx`、`CreatePage.tsx`、`Common.tsx`、`gallery-icons.ts`、`fetch-gallery-icons.mjs`、`tauri.conf.json`、`App.tsx`，新增 `GalleryTile.tsx`，替换 6 张图标。预计 2–3 小时，不含图标素材搜集。

---

## 七、已确认

1. 窗口默认尺寸：820×1120。
2. 图标底板：透明 / 白底 logo 内缩，彩色边缘满铺。
3. 运行时版本胶囊：移入「关于」。

## 八、实施记录（2026-11-29）

- 已完成：图标分类与内缩、素材替换、头部瘦身、搜索 / 分类 / 网格间距、820×1120 窗口与 800 内容列。
- 与方案的差异：未新增 `GalleryTile`，改为扩展 `AppIcon`（新增 `fit` / `inset`）；fit 规则细化为「透明或白底 logo 内缩，彩色边缘满铺」；DevDocs（160）与 MFP（128）维持站点最大尺寸，在 64px 展示尺寸下足够清晰。
- 素材：Claude、小红书、微信读书改为 512px App Store 图；GitHub 升到 512px。
- 验证：`pnpm build`、`pnpm tauri build`（`Pake UI_0.1.1_x64-setup.exe`，9.27 MiB）通过；浏览器 820×1120 与桌面端截图核对完成；33 张本地图标全部可加载。
- 后续调整（同日）：按「精致小巧」方向收两档——窗口 560×820，图标 72，搜索 44、分类 24、标签 12px、品牌 24px；Tailwind `sm` 断点提到 32rem，保证 520px 起走桌面尺寸。
- 外观可配置（同日）：新增「⋯ → 外观设置」，窗口宽度 480–1000、高度 520–1200、图标 40–96 实时生效；默认 520×760 / 图标 64；列数按「图标 + 24」自动填充；偏好存 `%APPDATA%\PakeUI\prefs.json`，启动时由 Rust 应用后再显示窗口；尺寸按当前显示器收口，避免超出屏幕。
- 品牌（同日）：产品名改为 **Pane**（只保留英文名），图标为石墨底 + 两个错位圆角窗格（松灰、米白）+ 右下角绿点；窗口标题、安装包、应用发布名同步。
- 编辑防丢失（同日）：排查「编辑取消隐藏窗口边框后打开应用仍无边框」——生成应用的 `pake.json` 与 `apps.json` 均仍为 `true`，说明修改未提交；保存链路本身正常（重新勾选/取消并点「保存并重新生成」后配置正确写入）。修复两点：① 顶部「返回」或切换页签时若有未保存修改，先弹「放弃未保存的修改？」确认；② 设置开关整行可点击，不再需要精确点中开关。验证：浏览器预览中完成取消勾选→返回拦截→继续编辑/放弃修改三条路径；桌面端重新在编辑器里取消「隐藏窗口边框」并保存后，生成应用窗口恢复系统边框。
- 边框记忆（同日）：生成应用再次取消边框后，排查发现 `%APPDATA%\<identifier>\.window-state.json` 里记着 `decorated: true`，窗口状态插件会在下次启动时把边框加回来，覆盖 `pake.json` 的 `hide_window_decorations`。运行时已把 `StateFlags::DECORATIONS` 从恢复与保存集合中排除（`lib.rs` 插件注册、`invoke.rs` 与 `setup.rs` 的退出保存）；有值时的 `decorations(false)` 本身在 Windows 上正常（无边框由 `WM_NCCALCSIZE` 实现，`GWL_STYLE` 仍带 `WS_CAPTION`，不能用样式位判断，需看窗口截图）。另外 `runtime-src/dist` 被 gitignore，`scripts/build-runtime.mjs` 会先补一个空 `index.html`，否则 `frontendDist` 缺失导致 cargo 构建失败。
- 应用图标（同日）：「我的应用」里的图标显示为字母占位（紫色 E）。原因是列表用 `convertFileSrc(iconPath)` 生成 Windows 的 `http://asset.localhost/...`，但 `tauri.conf.json` 未启用 `assetProtocol`，CSP 的 `img-src` 也未放行该来源，图片被拦后回退成字母。修复：启用 asset 协议并限定范围（应用本地数据、`%LOCALAPPDATA%`、`%APPDATA%`、用户目录、桌面/下载/文档/图片/临时目录），CSP 放行 `asset:` 与 `http(s)://asset.localhost`，`tauri` 依赖开启 `protocol-asset` feature。验证：重新构建并安装后，「我的应用」中 Excalidraw 显示真实图标。
- 图标重设计（同日）：参考 Pake 原版图标（米白 `#F3ECE2` 底、墨色 `#2B221D` 剪影、四周留白的圆角方块），把 Pane 图标改为「窗中窗」——大窗描边、小窗实心并含米白页面与绿色状态点，去掉原来的石墨底满铺样式。源稿为 `src-tauri/icons/pane.svg`，用 Chrome 无头渲染 1024px PNG 后经 `pnpm tauri icon` 重新生成 ico、icns、各尺寸 PNG、Windows 商店图与 Android/iOS 图标。
- 导航条（同日）：新增可选浮动导航条，默认关闭。设置「显示导航条」开启后，运行时在 Windows/Linux 注入 `inject/nav_bar.js`，在页面左下角显示返回、前进、回到首页三个按钮，只在有历史可走时出现；Windows 侧由 `nav_overlay.rs` 订阅 WebView2 的 `HistoryChanged` 与 `NavigationCompleted`，把 `CanGoBack/CanGoForward` 推给页面。点击走已有的 `webview_navigate` 命令，错误页同样可用。由 `pake.json` 的 `windows[0].navigation_buttons`（bool，默认 false）控制；Pane 端 `build_pake_json` 不再仅限 macOS，编辑器开关也在 Windows 显示。验证：本地两页站点测试应用完成 A→B、后退、前进、回首页，按钮可用状态与页面历史一致；新增 `navigation_buttons_are_opt_in_on_every_platform` 单测。
- 导航条与图标修复（2026-11-30）：导航条位置/样式不生效，是因为 0.1.5 打包的 `PakeRuntime.exe` 仍是 11-29 18:52 的构建，二进制里没有 `navigation_bar_position` / `navigation_bar_style`；`pake.json` 本身写入正确。修复：`tauri.conf.json` 的 `beforeBuildCommand` 改为 `pnpm build && pnpm build:runtime`，release 的 Rust 缓存工作区加入 `runtime-src/src-tauri`，运行时版本升到 3.21.1，已在「我的应用」里按运行时不匹配提示重新生成。图标空白，是因为站点只提供 SVG favicon（`/imgs/favicon.svg`，内部是 `<image>` 位图），`image` crate 不支持 SVG，退回字母图标时 Segoe UI 又没有「韓」字形，得到空白绿块。修复：引入 `resvg`（启用 `raster-images`）把 SVG 光栅化后再解码；字母兜底改为遍历微软雅黑 / 黑体 / 苹方 / Noto CJK，只选含该字形的字体；同时修正 `OutlinedGlyph::draw` 的居中偏移（原先减去 `bounds.min` 会把字形推出画布）。验证：29 项单测通过（含真实 favicon 光栅化、CJK 字形不触边）；重建后的运行时二进制包含 `navigation_bar_position`；`pnpm build` 通过。
- 导航条轻量化（2026-11-30）：把浮动导航条从固定深色胶囊改成「静止尽量不存在」的一套。`pake.json` 新增 `windows[0].navigation_bar_style`（`tab` 微签 / `hot` 无痕热区 / `ghost` 自适应幽灵 / `reveal` 导航后浮现 / `classic` 原深色条，默认 `tab`）与 `navigation_bar_position`（`bottom_left` 默认、`bottom_right`、`top_left`、`top_right`、`bottom_center`）。`nav_bar.js` 重写为图标条：28px 按钮、16px 图标、1.6 描边；微签在页边留 5×34 细签，悬停展开；热区是 48×48 不可见区域；幽灵只显示图标，并按 `body` / `html` 底色自动切换墨色或白色；浮现只在导航状态变化后显示 2.4 秒。宿主定位改为内联写入，避免 `all:initial` 覆盖 `:host` 的 `left/bottom`。编辑器在「显示导航条」下新增样式下拉与 3×2 位置网格，仅非 macOS 且开关开启时显示。Linux 没有原生历史事件，`reveal` 的「导航后出现」退化为悬停角落唤出。验证：`pnpm build`；Pane `cargo test --lib` 25 项、运行时 `cargo test --lib` 145 项全部通过；用真实 `nav_bar.js` 在 1200×760 页面上核对微签静止/展开、右上、底部居中、幽灵深色、浮现与经典样式。
