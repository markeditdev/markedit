# @markedits/plugin-gfm

GitHub Flavored Markdown 扩展，保持 markedit 的 Worker 渲染路径。

## 特性

- **表格与删除线**：由 markdown-it 默认 preset 提供，本插件**不会**重复安装表格或删除线解析规则。
- **任务列表**：`- [ ] todo` / `- [x] done` 通过 `markdown-it-task-lists` 渲染。插件使用 `transformHtml` 仅对包含任务项的块在主线程重新渲染，其余块继续留在 Web Worker 中处理。

## 安装

```bash
npm install @markedits/markedit @markedits/plugin-gfm
```

`@markedits/markedit` 与 `markdown-it`（v14）是 peer 依赖。

## 用法

```vue
<script setup lang="ts">
import { MarkdownEditor } from '@markedits/markedit'
import { gfmPlugin } from '@markedits/plugin-gfm'
import '@markedits/markedit/style.css'

const plugins = [gfmPlugin()]
</script>

<template>
  <MarkdownEditor v-model="markdown" :plugins="plugins" />
</template>
```

## 选项

| 选项 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `taskLists` | `boolean` | `true` | 将 `[ ]` / `[x]` 列表项渲染为复选框 |

## 导出

```ts
import { gfmPlugin, hasTaskList, renderTaskListBlock } from '@markedits/plugin-gfm'

const plugin = gfmPlugin({ taskLists: true })
hasTaskList('- [x] done') // true
renderTaskListBlock('- [x] done') // 带复选框的 HTML
```

| 导出 | 说明 |
| --- | --- |
| `gfmPlugin(options?)` | 创建 GFM 插件；别名 `createGfmPlugin` |
| `hasTaskList(markdown)` | 判断 Markdown 是否包含任务项 |
| `renderTaskListBlock(markdown)` | 用 `markdown-it-task-lists` 渲染任务列表块 |

插件输出标准的 `contains-task-list`、`task-list-item`、`task-list-item-checkbox` 类名，主包基础样式已适配。
