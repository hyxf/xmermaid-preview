# 代理指引

## 项目目标

这是一个轻量 VS Code Mermaid `.mmd` 预览扩展。使用随扩展打包的 Mermaid 引擎在 Webview 中渲染图表；不提供 Markdown 预览，不引入 Markdown 渲染、Crossnote 或外部 CDN 运行时。

## 支持范围

- 支持 `.mmd` 扩展名和 VS Code `mermaid` 语言 ID。
- 最低支持 VS Code 1.106；侧栏视图容器为 `secondarySidebar`。
- Mermaid 初始化使用 `securityLevel: 'strict'`。原始 Mermaid 源码不能作为 HTML 注入；错误文本使用 `textContent` 显示。
- 对 `style` 和 `classDef` 中可识别的不透明纯色 `fill`，在未指定 `color` 时补充对比度较高的文字色；保留用户显式设置的文字色。
- 预览支持 PNG/SVG 导出、默认开启的拖动、打开源文件、缩小、放大、重置，以及由 `mermaid.vscode.scrollZoom` 控制的滚轮缩放。打开源文件按钮位于重置左侧；滚轮缩放默认关闭。
- 导出文件通过 VS Code 保存对话框写入；Mermaid 和图标资源随扩展打包，不依赖运行时 CDN。
- 编辑器预览按源 URI 复用，源文档变化时更新对应预览。
- 侧栏预览默认跟随活动 Mermaid 文档；锁定后保持当前源文件。标题栏提供锁定、刷新、打开源文件和弹出到编辑器操作。源文件失效或删除后清理侧栏预览和相关上下文状态。
- 主题设置 `mermaid.vscode.theme` 为资源范围设置。读取、写入和同步主题时必须使用对应源 URI，不能把一个文件夹的主题广播给所有预览。图表自身声明的主题优先于扩展主题。
- 错误面板显示前重置旧图表的缩放和平移；错误信息由可滚动的面板承载。
- 新增或修改用户可见的预览行为时，同步更新 `README.md`。

## 架构

- `src/extension.ts` 导出桌面版扩展入口。
- `src/extension-common.ts` 注册预览命令、Webview 侧栏提供器及文档、活动编辑器和配置事件监听器。
- `src/preview-provider.ts` 管理编辑器预览、侧栏预览、源文档状态、配置作用域、Webview 消息和 HTML。
- `media/webview/mermaid-entry.js` 是浏览器端入口，负责 Mermaid 渲染、主题、图标、错误显示、导出、源文件打开消息和缩放交互。
- `media/webview/preview.css` 提供 Webview 样式；`media/webview/prepare-icons.js` 处理 Logos 图标资源。
- `scripts/build.js` 打包扩展与 Mermaid Webview，并复制字体、样式和图标 JSON 到 `out/`。
- `package.json` 声明命令、快捷键、菜单、视图、语言、设置和依赖。

## 开发

- 包管理器使用 `package.json` 中固定的 pnpm 版本。
- 构建：`pnpm build`
- ESLint、Prettier 和 TypeScript 检查：`pnpm check:all`
- 监听扩展入口：`pnpm watch`。Webview 源码或资源变更后重新运行 `pnpm build`。
- 手动调试：在 VS Code 中按 F5，然后打开 `.mmd` 文件。
