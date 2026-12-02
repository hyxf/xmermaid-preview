# xMermaid

轻量的 VS Code Mermaid 图表预览扩展。它使用随扩展打包的 Mermaid 引擎，将 `.mmd` 文件渲染为 SVG，并在 VS Code Webview 中预览。

需要 VS Code 1.106 或更高版本。扩展不提供 Markdown 预览，也不需要运行时访问 CDN。

## 支持的文件

- `.mmd` 文件
- VS Code 的 `mermaid` 语言模式

## 打开预览

在受支持的文件中，可从命令面板、编辑器标题栏或资源管理器菜单打开预览：

- **xMermaid: Open xMermaid**：在当前编辑器组打开。
- **xMermaid: Open xMermaid to the Side**：在旁边的编辑器组打开。
- **xMermaid: Open xMermaid in Side Panel**：在 xMermaid 侧栏打开。

命令 ID 统一使用 `xmermaid-preview.` 前缀，例如 `xmermaid-preview.openPreview`。已有自定义快捷键或其他命令调用中的 `mermaid-preview.` 前缀需同步改为 `xmermaid-preview.`。

默认快捷键：

- `Ctrl+Shift+V`（macOS：`Cmd+Shift+V`）：打开预览。
- `Ctrl+K V`（macOS：`Cmd+K V`）：在旁边打开预览。

## 升级 xMermaid

在命令面板运行 **xMermaid: Check for Updates** 可立即检查稳定版。默认情况下，扩展启动 15 秒后会自动检查，每 24 小时最多一次。可通过 `mermaid.vscode.update.enabled` 关闭更新检查，或通过 `mermaid.vscode.update.autoCheck` 关闭自动检查。发现新版本后可查看发布说明、稍后处理或忽略该版本；低于最低受支持版本时会要求升级。选择 **Upgrade Now** 后，扩展会下载 VSIX、验证 SHA-256，并交由 VS Code 安装。稳定版更新元数据由 GitHub Actions 发布至 GitHub Pages。

发布稳定版时推送 `vX.Y.Z` 标签。Release 工作流生成 VSIX、校验和与更新清单；随后 Pages 工作流将清单部署到 `https://hyxf.github.io/xmermaid-preview/update/stable.json`。仓库的 GitHub Pages 发布源需设为 **GitHub Actions**。若需强制旧版本升级，可设置仓库变量 `MERMAID_PREVIEW_MINIMUM_SUPPORTED_VERSION`，默认值为 `0.0.0`。

编辑器预览按源文件复用，文件修改后自动更新。侧栏预览默认跟随当前活动的 Mermaid 文件；锁定后保持当前文件。侧栏标题栏提供锁定或解锁、刷新、打开源文件以及将预览弹出到编辑器标签页的操作。侧栏源文件被删除后，预览和对应操作会清除。

刷新期间切换源文件时，旧文件的刷新结果不会覆盖当前预览。

在 VS Code 中删除侧栏源文件或其所在目录时，会立即清空预览、取消锁定并清除相关操作。

没有活动的 Mermaid 文件时，侧栏会提示打开或创建 `.mmd` 文件。锁定预览后，即使切换到其他文件或关闭源文件，当前图表仍会保留。解锁后会立即跟随当前活动的 Mermaid 文件；当前没有活动的 Mermaid 文件时则显示空状态。

## 预览操作

- 右上角提供拖动、重置、缩小、放大和“更多”菜单。“更多”菜单可设置样式、连线、流程图间距、流程图方向、字体和字号，也可设置滚轮缩放、打开源文件和导出。图表外观与布局算法在 VS Code 设置中配置。预览配置按当前源文件 URI 读取，并遵循 VS Code 的用户、工作区和文件夹设置范围；图表 frontmatter 中显式配置的 Mermaid 选项优先。流程图方向只改预览渲染副本，不修改源文件。导出时可在 VS Code 保存对话框中选择文件位置。拖动默认开启；拖动开启时预览区始终显示抓手光标，关闭后显示箭头。重置恢复到 100% 缩放。
- 鼠标滚轮缩放默认关闭。可在“更多”>“滚轮缩放”中选择“是”或“否”，对应设置为 `mermaid.vscode.scrollZoom`；设置变化会同步到已打开的预览。滚轮采用较细的缩放步进，减少每次滚动造成的缩放幅度。
- 窄侧栏中的方向、间距和字体子菜单会在视口内展开，避免向左超出预览区。
- 编辑源文件时会保留当前缩放和平移位置；连续输入会合并为一次渲染。
- Mermaid 语法错误会在图表区域显示可滚动的错误信息。进入错误状态时，视口会先复位，避免错误提示沿用旧图表的缩放或位置。
- 单张图表最多处理 90,000 个字符和 1,000 条边。

## 主题和图表样式

通过 `mermaid.vscode.theme` 选择预览主题，默认值为 `neo`。支持用户、工作区和工作区文件夹设置范围；从预览工具栏选择主题时，会更新当前源文件对应的配置范围。主题变更会同步到已打开的预览。图表通过 frontmatter 或 Mermaid 指令指定主题时，该主题优先，画布也会跟随。

通过 `mermaid.vscode.curveStyle` 设置 flowchart 连线样式，默认值为 `rounded`。也可以在预览工具栏主题选择后面的“连线”菜单中切换；设置按源文件作用域保存并同步到已打开的预览。预览使用 Mermaid 官方配置 API 设置 `layout: layered` 和 `layered.edgeRouting`；这是 Mermaid 12.3 起提供的 beta 布局，可能改变节点和连线的排布。菜单中的“阶梯”对应 layered 的 `stepped` 路由。图表自身 frontmatter 的配置优先级高于预览默认配置。

“图表外观”与“布局算法”通过 VS Code 的扩展设置配置：`mermaid.vscode.look` 支持跟随主题、经典和手绘；`mermaid.vscode.layout` 支持自动、ELK、Dagre 和 Layered。自动模式保留原行为：流程图使用 Layered，其他图表使用 ELK。流程图间距可分别设置节点间距和层级间距，支持 0–300；方向支持 TB、BT、LR 和 RL。方向会替换或补充预览副本中的根流程图声明，不修改源文件。字体默认跟随 Mermaid 对图表类型和主题的选择，也可选常用字体或输入字体族；字号支持 8–48。其他对应设置为 `mermaid.vscode.nodeSpacing`、`rankSpacing`、`direction`、`fontFamily` 和 `fontSize`；frontmatter 中的 Mermaid 配置优先于预览设置。

支持的主题：`neo`、`neo-dark`、`default`、`forest`、`base`、`dark`、`neutral`、`null`、`redux`、`redux-dark`、`redux-color`、`redux-dark-color`。参考扩展私有 Mermaid 分支中的 `mc` 主题不在当前打包的 Mermaid 引擎中。

对于 Mermaid `style` 和 `classDef` 中可识别的不透明纯色填充，如果没有显式设置文字色，预览会自动选择对比度较高的深色或浅色文字。用户显式设置的文字色会保留。Mermaid 使用严格安全级别，不启用图表中的原始 HTML。

## 图标

图标资源随扩展打包，预览和导出不需要从 CDN 加载。支持：

- Font Awesome 6：`fas:`（实心）、`far:`（常规）、`fab:`（品牌）。`fa:` 优先使用常规图标；同名图标不存在时使用实心图标。
- Iconify：`logos:`、`mdi:`、`aws:`、`azure:`、`gcp:`。

例如：

```mermaid
flowchart LR
  A("fab:fa-youtube Starter Guide")
  B@{ icon: "fa:gem", h: 24 }
  A --> B
```

Neo 主题下，图标节点使用主题渐变。云服务图标包与参考项目使用的私有图标包来源不同，同名前缀下的具体图标名称可能有差异。

图标来源：[Font Awesome Free](https://fontawesome.com/license/free)（CC BY 4.0）、[Material Design Icons](https://pictogrammers.com/library/mdi/)（Apache 2.0）、[SVG Logos](https://icon-sets.iconify.design/logos/)（CC0 1.0）、[AWS 图标包](https://www.npmjs.com/package/@robinmordasiewicz/icons-aws)（AWS Architecture Icons，CC BY-ND 2.0）、[Azure 图标包](https://www.npmjs.com/package/@robinmordasiewicz/icons-azure) 和 [GCP 图标包](https://www.npmjs.com/package/@robinmordasiewicz/icons-gcp)。

## 开发

项目使用 `package.json` 中固定的 pnpm 版本。

- `pnpm build`：构建桌面扩展和 Webview 资源。
- `pnpm check:all`：运行 ESLint、Prettier 和 TypeScript 检查。
- `pnpm watch`：监听扩展入口；Webview 源码或资源变更后重新运行 `pnpm build`。
- 在 VS Code 中按 F5，然后打开 `.mmd` 文件进行手动调试。
