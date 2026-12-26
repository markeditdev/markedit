# @markedits/plugin-mermaid

把 ` ```mermaid ` 围栏代码块渲染为 SVG 图表。

## 特性

- **仅动态导入**：只有检测到真实的 mermaid 代码块且该块滚动进入视口后，才会执行 `import('mermaid')`。没有图表的文档永远不会下载 Mermaid 运行时。
- **Worker 兼容**：使用 `onBlockMount` + `ctx.whenVisible`，保持 Worker 引擎与虚拟滚动，视口外的块被忽略。
- **主题跟随**：默认 `theme: 'auto'`，跟随 markedit 的亮暗主题；解析失败时展示独立的错误提示。
- 渲染时使用 `securityLevel: 'strict'`（可配置），避免不受信任的图表内容执行脚本。

## 安装

```bash
npm install @markedits/markedit @markedits/plugin-mermaid
```

`mermaid` 是该包的依赖，打包器会把它拆分为按需加载的异步 chunk。

## 用法

````vue
<script setup lang="ts">
import { MarkdownEditor } from '@markedits/markedit'
import { mermaidPlugin } from '@markedits/plugin-mermaid'
import '@markedits/markedit/style.css'

const markdown = `# Diagram

\`\`\`mermaid
graph LR
  A[Editor] --> B[Worker]
  B --> C[Preview]
\`\`\`
`
const plugins = [mermaidPlugin({ theme: 'auto' })]
</script>

<template>
  <MarkdownEditor v-model="markdown" :plugins="plugins" />
</template>
````

## 选项

| 选项 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `theme` | `'auto' \| 'default' \| 'dark' \| 'forest' \| 'neutral' \| 'base'` | `'auto'` | Mermaid 主题；`auto` 在 markedit 深色时映射为 `dark`，浅色为 `default` |
| `securityLevel` | `'strict' \| 'loose' \| 'antiscript' \| 'sandbox'` | `'strict'` | 透传给 `mermaid.initialize` |
| `mermaidConfig` | `Record<string, unknown>` | — | 额外的 Mermaid 配置 |

## 导出

| 导出 | 说明 |
| --- | --- |
| `mermaidPlugin(options?)` | 创建 Mermaid 插件；别名 `createMermaidPlugin` |
| `findMermaidBlocks(root)` | 在 DOM 中查找 mermaid 代码块 |
| `isMermaidClassName(className)` | 判断类名是否为 mermaid 代码块 |
| `MermaidPluginOptions` / `MermaidBlockMatch` | 类型导出 |

插件渲染成功后会为容器写入 `data-mermaid-rendered="true"` 并注入最小样式；失败时渲染 `.markedit-mermaid-error[role="alert"]`，错误信息形如 `Mermaid render failed: ...`。渲染失败与加载失败都会打印 `console.warn('[markedit] mermaid ...')` 并清理挂起标记。
