# @markedits/plugin-math

基于 KaTeX 的数学公式插件，支持 `$...$` 行内公式与 `$$...$$` 块级公式。

## 特性

- 使用 [KaTeX](https://katex.org/) 渲染数学公式，遵守「分隔符内侧不贴空格、不跨行、支持转义」的规则，避免把 `$ 5` 之类的价格文本误判为公式。
- **懒加载**：只有可见的块才会通过 `ctx.whenVisible` 动态 `import('katex')`，视口外的块不会触发加载。
- **Worker 兼容**：使用 `onBlockMount` 而不是 `setupMarkdownIt`，保持 Worker 引擎与增量解析。
- 跳过 `pre`、`code`、`kbd`、`script`、`style`、`svg` 与已有 `.katex` 节点；转义美元符号 `\$` 保持原样。

## 安装

```bash
npm install @markedits/markedit @markedits/plugin-math
```

## 样式

KaTeX 的样式和字体需要宿主引入一次：

```ts
import 'katex/dist/katex.min.css'
```

## 用法

```vue
<script setup lang="ts">
import { MarkdownEditor } from '@markedits/markedit'
import { mathPlugin } from '@markedits/plugin-math'
import '@markedits/markedit/style.css'
import 'katex/dist/katex.min.css'

const markdown = '# Math\n\nEuler: $e^{i\\pi}+1=0$\n\n$$\\int_0^1 x^2\\,dx = \\frac{1}{3}$$'
const plugins = [mathPlugin()]
</script>

<template>
  <MarkdownEditor v-model="markdown" :plugins="plugins" />
</template>
```

## 选项

| 选项 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `inline` | `boolean` | `true` | 启用 `$...$` 行内公式 |
| `display` | `boolean` | `true` | 启用 `$$...$$` 块级公式 |
| `throwOnError` | `boolean` | `false` | 无效 TeX 时抛出错误而不是渲染错误提示 |
| `katexOptions` | `KatexOptions` | — | 透传给 KaTeX 的选项（如 `macros`、`trust`） |

## 导出

```ts
import { splitMathText, renderMathInElement, hasMathInElement } from '@markedits/plugin-math'

splitMathText('Euler: $e^{i\\pi}$')
await renderMathInElement(document.querySelector('.content')!)
```

| 导出 | 说明 |
| --- | --- |
| `mathPlugin(options?)` | 创建数学公式插件；别名 `createMathPlugin` |
| `splitMathText(text)` | 把纯文本拆分为普通文本与公式片段 |
| `renderMathInElement(element, options?)` | 在 DOM 元素内查找并渲染公式 |
| `hasMathInElement(element)` | 判断元素内是否包含公式候选 |
| `MathPluginOptions` / `MathSegment` | 类型导出 |
