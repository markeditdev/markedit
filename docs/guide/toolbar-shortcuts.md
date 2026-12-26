# 工具栏与快捷键

## 工具栏

`MarkdownToolbar` 只做视图：按钮使用内联 SVG 图标，hover / focus 时通过 CSS tooltip 显示动作名与格式化后的快捷键，并按组用分隔线区分。

`useToolbar(editor)` 返回 `{ actions, groups, active, execute }`：

- `actions`：15 个声明式动作（标题 1–3、引用、无序/有序列表、代码块、加粗、斜体、删除线、行内代码、链接、分割线、表格、任务列表等）；
- `groups`：按「标题 / 行内 / 块级 / 插入」四组分好；
- `active`：`Ref<Set<ToolbarActionId>>`，由 `detectActiveActions(state)` 根据当前选区与所在行推导，随光标移动自动刷新；
- `execute(actionId)`：执行对应 CodeMirror 命令，返回是否执行成功。

自定义工具栏时可以直接复用：

```vue
<script setup lang="ts">
import { MarkdownToolbar, useEditor, useToolbar } from '@markedits/markedit'

const editor = useEditor()
const { actions, groups, active, execute } = useToolbar(editor)
</script>

<template>
  <MarkdownToolbar :groups="groups" :active="active" @execute="execute" />
  <div :ref="editor.container" style="height: 480px" />
</template>
```

`actions`、`groups` 是普通数组，`active` 是 `Ref<Set<ToolbarActionId>>`，`execute(id)` 返回 `boolean`。

按钮带有 `data-action`、`aria-pressed` 等属性，方便自定义样式。

## 快捷键

`Mod` 在 Windows / Linux 上是 `Ctrl`，在 macOS 上是 `⌘`。快捷键只在编辑区聚焦时生效，并会忽略输入法组合态（`isComposing`）与已阻止的默认事件。

| 快捷键 | 动作 |
| --- | --- |
| `Mod+B` | 加粗 |
| `Mod+I` | 斜体 |
| `Mod+Shift+X` | 删除线 |
| `Mod+\`` | 行内代码 |
| `Mod+K` | 插入链接（自动选中 `https://`） |
| `Mod+Shift+C` | 代码块 |
| `Mod+S` | 触发 `save` 事件并阻止浏览器保存页面 |

### 自定义快捷键

`useShortcuts` 接收与 `useToolbar` 相同的 `editor` 与可选 `toolbar`，通过 `bindings` 追加或覆盖绑定：

```ts
import { useShortcuts } from '@markedits/markedit'

useShortcuts({
  editor,
  toolbar,
  onSave: (value) => saveToServer(value),
  extra: [
    {
      id: 'custom-strike',
      code: 'KeyD',
      shift: true,
      run: 'strikethrough',
      description: 'Strikethrough',
    },
  ],
})
```

绑定通过 `event.code` 与修饰键（`mod` 即 `Ctrl` / `⌘`，`shift`）精确匹配，`run` 是工具栏动作 id 或特殊的 `save`。

绑定通过 `event.code` 与修饰键（`mod` / `shift`）精确匹配；`onSave` 存在时 `Mod+S` 会阻止浏览器默认行为。当 `container` 元素变化时会自动重新绑定监听器，并在作用域销毁时解绑。
