# 快速上手

`markedit` 是一个基于 **CodeMirror 6**、**markdown-it**、**Pinia** 与 **CSS 变量** 的 Vue 3 Markdown 编辑器，面向大文件与可扩展场景设计。

## 环境要求

- Node.js >= 20.19
- Vue >= 3.4
- Pinia ^2.1 或 ^3（使用 `MarkdownEditor` 时需要；独立的 `MdPreview` 在没有 Pinia 时也能工作）

## 安装

```bash
npm install @markedits/markedit pinia vue
```

按需安装插件（每个插件都是独立的 npm 包）：

```bash
npm install @markedits/plugin-gfm @markedits/plugin-highlight \
  @markedits/plugin-math @markedits/plugin-mermaid \
  @markedits/plugin-upload @markedits/plugin-toc
```

## 最小示例

```ts
// main.ts
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'

createApp(App).use(createPinia()).mount('#app')
```

```vue
<!-- App.vue -->
<script setup lang="ts">
import { ref } from 'vue'
import { MarkdownEditor } from '@markedits/markedit'
import '@markedits/markedit/style.css'

const markdown = ref('# Hello markedit\n\n开始写作吧。')
</script>

<template>
  <MarkdownEditor v-model="markdown" height="640px" />
</template>
```

## 按需接入插件

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { MarkdownEditor } from '@markedits/markedit'
import '@markedits/markedit/style.css'
import 'katex/dist/katex.min.css'
import { gfmPlugin } from '@markedits/plugin-gfm'
import { highlightPlugin } from '@markedits/plugin-highlight'
import { mathPlugin } from '@markedits/plugin-math'
import { mermaidPlugin } from '@markedits/plugin-mermaid'

const markdown = ref('# Plugins\n\n- [x] task\n\n```ts\nconst answer = 42\n```\n\n$E=mc^2$')
const plugins = [gfmPlugin(), highlightPlugin(), mathPlugin(), mermaidPlugin()]
</script>

<template>
  <MarkdownEditor v-model="markdown" :plugins="plugins" height="100%" />
</template>
```

## 只渲染预览

不需要编辑器时，可以只引入 `MdPreview`：

```vue
<script setup lang="ts">
import { MdPreview } from '@markedits/markedit'
import '@markedits/markedit/style.css'
</script>

<template>
  <MdPreview source="# 只需要渲染预览" />
</template>
```

## 本地开发

```bash
npm install
npm run dev          # 启动 playground: http://127.0.0.1:5173
npm run test         # Vitest 单元测试
npm run test:coverage
npm run test:e2e     # Playwright E2E（自动探测本机 Edge / Chrome）
npm run build        # 构建主包、六个插件与 playground
npm run docs:dev     # 本地预览本文档站
```

下一步：

- [编辑器与独立预览](/guide/editor) 了解组件 props、事件与暴露方法
- [插件系统](/guide/plugins) 了解插件契约与自定义插件
- [性能与大文件](/guide/performance) 查看基准数据与实现原理
