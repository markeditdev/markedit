# 编辑器与独立预览

markedit 导出三个视图组件：`MarkdownEditor`、`MdPreview` 与 `MarkdownToolbar`。组件只负责视图，编辑、解析、滚动、主题等逻辑分别由 [Composables](/api/composables) 承担。

## MarkdownEditor

完整编辑器包含顶部工具栏、CodeMirror 6 编辑区与虚拟滚动预览区，并通过 `EditChannel` 把增量编辑以 `DocumentEdit` 流的形式传给预览引擎，避免每次按键复制整篇文档。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { MarkdownEditor } from '@markedits/markedit'
import type { MarkeditPlugin } from '@markedits/markedit'
import '@markedits/markedit/style.css'

const markdown = ref('# Hello')
const plugins: MarkeditPlugin[] = []
</script>

<template>
  <MarkdownEditor v-model="markdown" :plugins="plugins" height="640px" />
</template>
```

### Props

| prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `modelValue` | `string` | — | Markdown 内容，支持 `v-model` |
| `plugins` | `MarkeditPlugin[]` | `[]` | 插件列表，按需传入 |
| `theme` | `'light' \| 'dark' \| 'auto'` | store 中的值 | 受控主题；不传时跟随 `useTheme` 的全局 store |
| `height` | `string` | `'640px'` | 编辑器外壳高度，例如 `100%` |
| `placeholder` | `string` | `'Start writing Markdown…'` | 空状态占位文案 |
| `toolbar` | `boolean` | `true` | 是否显示工具栏 |
| `scrollSync` | `boolean` | `true` | 是否开启编辑区 ↔ 预览区双向滚动同步 |
| `readOnly` | `boolean` | `false` | 只读模式 |
| `worker` | `boolean` | `true` | 在 Web Worker 中解析渲染；`false` 强制主线程增量引擎 |

### 事件

| 事件 | 参数 | 说明 |
| --- | --- | --- |
| `update:modelValue` | `string` | 文档变化（用于 `v-model`） |
| `change` | `string` | 文档变化 |
| `save` | `string` | 按下 `Mod+S` 时触发，已阻止浏览器默认保存 |

### 暴露方法

通过模板 ref 调用：

```ts
const editorRef = ref<InstanceType<typeof MarkdownEditor>>()

editorRef.value?.focus()
editorRef.value?.getValue()
editorRef.value?.setValue('# Replaced')
editorRef.value?.scrollPreviewToLine(120)
const view = editorRef.value?.getView() // EditorView | null
const editor = editorRef.value?.editor // useEditor 返回值
```

## MdPreview

`MdPreview` 可脱离编辑器单独使用，内置块级虚拟滚动。内容来源优先级：

1. 传入 `source`（响应式全文）；
2. 处于 `MarkdownEditor` 内时使用其 provide 的增量编辑通道；
3. 读取 Pinia store 的 `markdown`（没有安装 Pinia 时自动跳过）。

```vue
<script setup lang="ts">
import { MdPreview } from '@markedits/markedit'
import { highlightPlugin } from '@markedits/plugin-highlight'
import '@markedits/markedit/style.css'

const plugins = [highlightPlugin()]
</script>

<template>
  <MdPreview source="# 独立预览" :plugins="plugins" theme="dark" />
</template>
```

### Props

| prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `source` | `string` | — | 完整 Markdown 源；不传则使用编辑通道或 store |
| `plugins` | `MarkeditPlugin[]` | `[]` | 插件列表 |
| `theme` | `'light' \| 'dark' \| 'auto'` | 继承 | 覆盖局部主题 |
| `worker` | `boolean` | `true` | 是否使用 Web Worker |
| `overscan` | `number` | `400` | 视口上下额外渲染的像素范围 |

### 暴露方法

| 方法 | 说明 |
| --- | --- |
| `getElement()` | 获取预览滚动容器 `HTMLElement \| null` |
| `scrollTo(top)` | 滚动到指定像素位置 |
| `scrollToSourceLine(line)` | 滚动到指定 0 起始源码行附近 |

## MarkdownToolbar

纯视图工具栏，接收 `groups`、`active`、`disabled`，发出 `execute(actionId)`。通常无需直接使用 `MarkdownEditor` 已内置它；自定义布局时可结合 [`useToolbar`](/api/composables#usetoolbar) 自行渲染。

## 使用 Composables 自行组装

如果需要自定义编辑器布局，可以直接使用 `useEditor`：

```vue
<script setup lang="ts">
import { onMounted } from 'vue'
import { useEditor } from '@markedits/markedit'

const editor = useEditor({
  initialValue: '# Custom layout',
  onChange: (value) => console.log(value),
})

onMounted(() => editor.focus())
</script>

<template>
  <div :ref="editor.container" style="height: 480px" />
</template>
```

`useEditor` 的选项：`plugins`、`placeholder`、`readOnly`、`initialValue`、`onChange`、`onEdit`。
返回值包含 `container`（绑定到宿主元素）、`view`、`isReady`、`focus()`、`getView()`、`getValue()`、`setValue()`、`insertText()`、`destroy()`。

更多参数与返回值见 [Composables](/api/composables)。
