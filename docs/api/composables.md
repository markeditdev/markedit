# Composables

所有逻辑都抽离为可独立使用的 composables，组件只负责视图。`markedit` 主入口导出以下 composables。

## useEditor

管理 CodeMirror 6 实例生命周期，并与 Pinia store 双向同步。

```ts
const editor = useEditor({
  plugins: [],
  placeholder: 'Start writing Markdown…',
  readOnly: false,
  initialValue: '# Hello',
  onChange: (value) => {},
  onEdit: (edit, meta) => {},
})
```

选项：

| 选项 | 类型 | 说明 |
| --- | --- | --- |
| `plugins` | `MarkeditPlugin[]` | 插件的 `editorExtensions` 会被加入扩展列表 |
| `placeholder` | `string` | 空状态占位文案 |
| `readOnly` | `boolean` | 只读模式 |
| `initialValue` | `string` | store 中还没有文档时使用的初始内容 |
| `onChange` | `(value: string) => void` | 用户编辑导致文档变化时调用 |
| `onEdit` | `(edit: DocumentEdit, meta: { external: boolean }) => void` | 每次文档变更（含外部同步）都会调用，返回合并后的替换区间 |

返回值：

| 成员 | 类型 | 说明 |
| --- | --- | --- |
| `container` | `Ref<HTMLElement \| null>` | 绑定到编辑区宿主元素：`<div :ref="editor.container" />` |
| `view` | `ShallowRef<EditorView \| null>` | CodeMirror 视图 |
| `isReady` | `Ref<boolean>` | 视图是否已创建 |
| `focus()` / `getView()` / `getValue()` / `setValue()` / `insertText()` / `destroy()` | 方法 | 编辑器操作 |

外部对 store 的修改（例如父组件更新受控值）会镜像到编辑器视图，但不会再次触发 `onChange`。

## usePreview

驱动预览管线：初始化全量解析、编辑时应用增量 `BlockPatch`、版本缺口时重同步。

```ts
const preview = usePreview({
  source,              // 响应式全文（独立预览模式）
  editSource,          // 来自编辑器的 EditChannel（二选一或与 source 搭配）
  plugins,             // 响应式插件数组，变化时重连引擎
  worker: true,
  onError: (error) => {},
})
```

| 选项 | 类型 | 说明 |
| --- | --- | --- |
| `source` | `MaybeRefOrGetter<string>` | 响应式 Markdown 全文 |
| `editSource` | `EditChannel` | 增量编辑通道（`MarkdownEditor` 通过 `provide` 提供） |
| `plugins` | `MaybeRefOrGetter<MarkeditPlugin[]>` | 插件列表；数组引用变化时重连引擎并重挂块 |
| `worker` | `MaybeRefOrGetter<boolean \| undefined>` | `false` 强制主线程引擎 |
| `onError` | `(error: unknown) => void` | 解析 / 引擎 / 插件错误回调 |

返回值：

| 成员 | 类型 | 说明 |
| --- | --- | --- |
| `blocks` | `ShallowRef<PreviewBlock[]>` | 当前块列表 |
| `version` | `Ref<number>` | 当前块列表对应的文档版本 |
| `mode` | `Ref<'worker' \| 'local'>` | 实际引擎模式 |
| `isRendering` | `Ref<boolean>` | 是否正在全量解析 |
| `error` | `Ref<unknown>` | 最近一次错误 |
| `resync()` | `() => void` | 用最新源码触发全量重解析 |
| `dispose()` | `() => void` | 释放引擎与订阅（在 Vue 作用域内自动调用） |

`transformHtml` 钩子由 `usePreview` 在主线程逐块执行，并对结果重新计算 `textLength`；插件抛错时调用 `onError` 并保留原始块 HTML。订阅编辑通道之前到达的编辑会在订阅后按版本顺序回放；版本出现缺口时自动使用快照重同步。

## useVirtualBlocks

块级虚拟滚动：只计算并渲染视口附近的块。

```ts
const { visibleBlocks, totalHeight, setBlockHeight, getLineTop, scrollToLine, subscribeScroll } =
  useVirtualBlocks({ blocks, container, overscan: 400, onScroll })
```

| 选项 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `blocks` | `ShallowRef<PreviewBlock[]>` | — | 块列表 |
| `container` | `Ref<HTMLElement \| null>` | — | 滚动容器 |
| `overscan` | `number` | `400` | 视口上下额外渲染的像素 |
| `onScroll` | `(metrics: ScrollMetrics) => void` | — | 滚动回调 |

返回值：

| 成员 | 说明 |
| --- | --- |
| `visibleBlocks` | `ComputedRef<VirtualBlockItem[]>`，每项包含 `block`、`index` 与绝对 `top` |
| `totalHeight` | `ComputedRef<number>`，虚拟内容总高度 |
| `setBlockHeight(id, height)` | 上报实测块高度（四舍五入到 0.5px），以锚点补偿 `scrollTop` |
| `getLineTop(line)` | 二分查找指定源码行所在块的近似顶部偏移 |
| `scrollToLine(line)` | 滚动容器使指定源码行位于顶部附近 |
| `subscribeScroll(listener)` | 订阅滚动指标，返回取消订阅函数 |

独立导出 `estimateBlockHeight(block)` 用于未测量块的高度估算：代码块按源码行数计算，`<hr>` 固定高度，其余按文本长度与源码行数估算。

## useToolbar

```ts
const { actions, groups, active, execute } = useToolbar(editor)
```

| 成员 | 类型 | 说明 |
| --- | --- | --- |
| `actions` | `ToolbarAction[]` | 15 个声明式动作 |
| `groups` | `ToolbarGroup[]` | 按 heading / inline / block / insert 分组 |
| `active` | `Ref<Set<ToolbarActionId>>` | 当前选区激活的动作集合 |
| `execute(actionId)` | `(id: string) => boolean` | 执行动作，未知或失败返回 `false` |
| `detectActiveActions(state)` | `(state: EditorState) => Set<ToolbarActionId>` | 纯函数，独立导出 |
| `formatShortcut(shortcut)` | `(shortcut: string) => string` | 把 `Mod+Shift+X` 格式化为平台显示文案 |

## useShortcuts

```ts
const { bindings } = useShortcuts({ editor, toolbar, onSave, extra })
```

| 选项 | 类型 | 说明 |
| --- | --- | --- |
| `editor` | `UseEditorReturn` | 编辑器实例，监听其 `container` 上的捕获阶段 `keydown` |
| `toolbar` | `Pick<UseToolbarReturn, 'execute'>` | 用于执行动作类快捷键 |
| `onSave` | `(markdown: string) => void` | `Mod+S` 回调（无论是否提供都会阻止浏览器保存） |
| `extra` | `ShortcutDefinition[]` | 追加或覆盖默认绑定 |

`ShortcutDefinition` 为 `{ id, code, shift?, run, description }`，`code` 使用 `KeyboardEvent.code`（如 `KeyB`、`Backquote`），`run` 是工具栏动作 id 或 `save`。默认绑定导出为 `defaultShortcuts`。监听器会忽略输入法组合态与已阻止的事件；`container` 变化时自动重绑定，作用域销毁时解绑。

## useTheme

```ts
const { mode, resolved, isDark, setMode, toggle } = useTheme({ target, mode })
```

| 成员 | 说明 |
| --- | --- |
| `mode` | `ComputedRef<'light' \| 'dark' \| 'auto'>` |
| `resolved` | `ComputedRef<'light' \| 'dark'>`，`auto` 解析后的结果 |
| `isDark` | `ComputedRef<boolean>` |
| `setMode(mode)` | 设置模式并写入 `localStorage('markedit-theme')` |
| `toggle()` | 在亮暗之间切换 |

`target` 默认为 `<html>`，用于设置 `data-markedit-theme` 与 `style.colorScheme`。存在 Pinia store 时与 `store.themeMode` 共享，否则使用模块级状态；`mode` 选项用于受控模式。`auto` 通过 `matchMedia('(prefers-color-scheme: dark)')` 监听系统变化。

## useScrollSync

双向比例滚动同步，带同步锁与期望位置校验以避免事件回环。

```ts
const { stop } = useScrollSync(editor, previewElementRef, {
  enabled: () => store.scrollSyncEnabled,
})
```

在 `editor.view` 与预览容器就绪后自动绑定监听；同一帧内的重复滚动被忽略，程序化滚动产生的回环事件会被识别并跳过。`stop()` 解除监听，作用域销毁时自动停止。

## 底层导出

| 导出 | 说明 |
| --- | --- |
| `useMarkeditStore` | Pinia store，见 [Store](/api/store) |
| `createMarkdownRenderer(plugins, options?)` | 与 Vue 解耦的 markdown-it 渲染器 |
| `MarkdownBlockParser` / `createMarkdownBlockParser(options?)` | 块级增量解析器 |
| `buildLineStarts(text)` / `lineIndexAtOffset(starts, offset)` | 行偏移辅助函数 |
| `createPreviewEngine(options)` | 预览引擎工厂（Worker 优先，失败回退主线程） |
| `observeVisibility(...)` | IntersectionObserver 可见性工具 |
| `EditChannelKey` / `PreviewRootKey` | provide / inject 注入键 |
