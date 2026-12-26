# Pinia Store

`markedit` 使用 Pinia 维护一份共享的编辑器状态。使用 `MarkdownEditor` 时需要在应用中安装 Pinia；独立的 `MdPreview` 与 `useTheme` 在没有 Pinia 时也能工作。

```ts
import { createPinia } from 'pinia'
import { useMarkeditStore } from '@markedits/markedit'

const pinia = createPinia()
app.use(pinia)

const store = useMarkeditStore()
store.setMarkdown('# Hello')
```

## 状态

| 字段 | 类型 | 初始值 | 说明 |
| --- | --- | --- | --- |
| `markdown` | `string` | `''` | 当前 Markdown 文档 |
| `themeMode` | `'light' \| 'dark' \| 'auto'` | `'light'` | 主题模式 |
| `scrollSyncEnabled` | `boolean` | `true` | 是否开启滚动同步 |
| `editorReady` | `boolean` | `false` | 编辑器是否就绪 |
| `charCount` | `number` | `0` | 字符数 |
| `lineCount` | `number` | `1` | 行数 |
| `wordCount` | `number` | `0` | 词数（CJK 按字计，拉丁文按词计） |

## 方法

| 方法 | 说明 |
| --- | --- |
| `setMarkdown(value, source?)` | 全量替换文档并重算统计；`source` 为 `'editor' \| 'external'` |
| `applyEditorEdit(edit, nextText?)` | 应用增量编辑（`{ from, to, insert }`）并只基于替换区间及相邻字符增量更新词数与行数，不扫描全文 |
| `setThemeMode(mode)` | 设置主题模式 |
| `setScrollSyncEnabled(enabled)` | 设置滚动同步开关 |
| `setEditorReady(ready)` | 设置编辑器就绪状态 |

直接给 `store.markdown` 赋值时，内部 `watch` 会兜底重算所有统计（`flush: 'sync'`），保证数据一致。`applyEditorEdit` 对越界偏移会 clamp 到文档范围内，并支持传入完整的新文本以避免再次拼接。

## 在组件中使用

```vue
<script setup lang="ts">
import { useMarkeditStore } from '@markedits/markedit'

const store = useMarkeditStore()
</script>

<template>
  <span>{{ store.lineCount }} 行 · {{ store.wordCount }} 字</span>
</template>
```

`MarkdownEditor` 内部通过 store 与 `useEditor`、`usePreview` 协同：编辑器输入通过 `applyEditorEdit` 增量更新状态，预览通过增量编辑通道接收同一组变更，因此统计与预览不会各自重算整篇文档。
