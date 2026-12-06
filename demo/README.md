# Mermaid 图表 Demo 集合

本压缩包包含 18 种 Mermaid 图表的独立示例，主题统一为“电商平台”，方便横向比较不同图表的表达能力。

## 文件清单

| 文件                | 图表类型    | 适用场景                     |
| ------------------- | ----------- | ---------------------------- |
| 01-flowchart.mmd    | 流程图      | 业务步骤、分支判断、异常路径 |
| 02-sequence.mmd     | 时序图      | 服务调用、接口交互、异步消息 |
| 03-class.mmd        | 类图        | 类、属性、方法、继承和关联   |
| 04-state.mmd        | 状态图      | 状态机、状态转换、子状态     |
| 05-er.mmd           | ER 图       | 数据库实体、字段和关系       |
| 06-gantt.mmd        | 甘特图      | 项目排期、依赖、里程碑       |
| 07-user-journey.mmd | 用户旅程图  | 用户阶段、行为和体验评分     |
| 08-pie.mmd          | 饼图        | 分类占比                     |
| 09-mindmap.mmd      | 思维导图    | 层级知识结构、模块拆分       |
| 10-timeline.mmd     | 时间线      | 事件和项目里程碑             |
| 11-quadrant.mmd     | 象限图      | 价值/成本等二维评估          |
| 12-requirement.mmd  | 需求图      | 需求、系统元素和验证关系     |
| 13-git-graph.mmd    | Git 图      | 分支、提交、合并和标签       |
| 14-sankey.mmd       | 桑基图      | 流量、转化和资源流向         |
| 15-architecture.mmd | 架构图      | 服务、基础设施和连接关系     |
| 16-c4-context.mmd   | C4 上下文图 | 系统边界、用户和外部系统     |
| 17-packet.mmd       | 数据包图    | 协议字段和位布局             |
| 18-xychart.mmd      | XY 图       | 柱状图、折线图和趋势         |

## 如何预览

### VS Code

1. 安装支持 Mermaid 的 Markdown 预览扩展，例如 Mermaid Markdown Syntax Highlighting / Markdown Preview Mermaid Support。
2. 新建 Markdown 文件，将 `.mmd` 文件内容放入 ` ```mermaid ` 代码块。
3. 打开 Markdown 预览。

也可以安装 Mermaid 官方 CLI，在本机渲染 SVG：

```bash
npm install -g @mermaid-js/mermaid-cli
mmdc -i 01-flowchart.mmd -o 01-flowchart.svg
```

批量渲染示例（在本目录执行）：

```bash
for file in *.mmd; do
  mmdc -i "$file" -o "${file%.mmd}.svg"
done
```

## 版本兼容说明

不同 Mermaid 版本对新图表语法的支持不同。`architecture-beta`、`sankey-beta`、`packet-beta`、`C4` 和部分 XY Chart 能力尤其需要较新的 Mermaid 版本。若预览失败，先升级 Mermaid 渲染器，再检查对应语法是否已进入稳定版本。

这些示例用于展示图表结构与语法能力；数据和业务内容均为虚构示例，不代表真实系统。
