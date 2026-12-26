# 插件系统

markedit 的每个功能都是独立的 `MarkeditPlugin`。插件通过 `plugins` 数组按需传入，未传入的插件不会被打包或执行。官方六个插件分别发布为独立 npm 包，你也可以在应用内直接编写内联插件。

## 插件契约

```ts
interface MarkeditPlugin {
  name: string

  setupMarkdownIt?: (md: MarkdownIt) => void

  transformHtml?: (html: string, markdown: string, block?: PreviewBlock) => string

  onBlocksChange?: (blocks: readonly PreviewBlock[], ctx: PreviewContext) => void

  onBlockMount?: (
    el: HTMLElement,
    block: PreviewBlock,
    ctx: BlockMountContext,
  ) => void | (() => void)

  editorExtensions?: () => Extension | Extension[]

  dispose?: () => void
}
```

| 钩子 | 执行位置 | 说明 |
| --- | --- | --- |
| `setupMarkdownIt(md)` | 主线程 | 在本地解析器的 markdown-it 实例上注册规则。**声明此钩子会让预览回退到主线程引擎**，适合必须进入解析阶段的语法扩展 |
| `transformHtml(html, markdown, block)` | 主线程，逐块 | 引擎产出块 HTML 后执行，Worker 与主线程模式均生效。返回新的 HTML 片段；抛错会被捕获并交给 `onError`，该插件对当前块的转换被跳过 |
| `onBlocksChange(blocks, ctx)` | 主线程 | 初始渲染、增量补丁与插件切换时调用，适合维护派生数据（例如目录） |
| `onBlockMount(el, block, ctx)` | 主线程 | 块挂载到预览 DOM 时调用，可返回清理函数。只在块接近视口时调用；使用 `ctx.whenVisible` 做进一步的懒加载 |
| `editorExtensions()` | 主线程 | 返回额外的 CodeMirror 6 扩展，用于编辑器交互（如上传插件） |
| `dispose()` | 主线程 | 预览销毁或插件替换时释放资源 |

### 上下文对象

`PreviewContext` 通过 `MdPreview` 的 `provide(PreviewRootKey)` 注入，同时作为 `onBlocksChange` 的第二个参数传入：

| 成员 | 说明 |
| --- | --- |
| `previewRoot` | 预览滚动容器元素，未挂载时为 `null` |
| `getBlocks()` | 当前块列表（只读快照） |
| `scrollToLine(line)` | 滚动预览使指定 0 起始源码行附近的块出现在顶部 |
| `getLineTop(line)` | 指定源码行所在块的近似顶部偏移（px） |
| `onPreviewScroll(listener)` | 订阅预览滚动（含 `scrollTop` / `scrollHeight` / `clientHeight`），返回取消订阅函数 |

`BlockMountContext` 在 `PreviewContext` 基础上增加：

| 成员 | 说明 |
| --- | --- |
| `theme` | 块挂载时解析后的主题 `'light' \| 'dark'` |
| `whenVisible(cb)` | 块真正进入视口时执行一次回调（可以是异步函数），返回取消监听的函数 |

## 编写内联插件

例如给所有外链加上 `target="_blank"`，使用 `onBlockMount` 后无需回退主线程，Worker 模式下同样生效：

```ts
import type { MarkeditPlugin } from '@markedits/markedit'

const externalLinksPlugin: MarkeditPlugin = {
  name: 'external-links',
  onBlockMount(el) {
    el.querySelectorAll('a[href]').forEach((link) => {
      const href = link.getAttribute('href') ?? ''
      if (/^https?:\/\//i.test(href)) {
        link.setAttribute('target', '_blank')
        link.setAttribute('rel', 'noopener noreferrer')
      }
    })
  },
}
```

需要修改解析结果的语法（例如自定义容器）可以组合 `setupMarkdownIt` 与 `transformHtml`：

```ts
const calloutPlugin: MarkeditPlugin = {
  name: 'callout',
  transformHtml(html, markdown) {
    if (!markdown.startsWith('> [!NOTE]')) return html
    return `<div class="callout-note">${html.replace(/^<blockquote>|<\/blockquote>$/g, '')}</div>`
  },
}
```

## 懒加载模式

昂贵的浏览器工作应放在 `onBlockMount` + `whenVisible` 中：

```ts
const lazyPlugin: MarkeditPlugin = {
  name: 'lazy-example',
  onBlockMount(el, _block, ctx) {
    if (!el.querySelector('.heavy')) return
    let cancelled = false
    const cancel = ctx.whenVisible(async () => {
      if (cancelled) return
      const mod = await import('./heavy-renderer')
      if (!cancelled) mod.render(el, ctx.theme)
    })
    return () => {
      cancelled = true
      cancel()
    }
  },
}
```

## 插件包约定

官方插件包遵循以下约定：

- 包名 `@markedits/plugin-<功能名>`，通过 `publishConfig.access = "public"` 公开发布；
- `exports` 同时提供 `types`、`import`（ESM）与 `require`（CJS），并导出 `./package.json`；
- `sideEffects: false`，tsup 构建开启 `treeshake`，重依赖通过动态 `import()` 隔离为异步 chunk；
- 在 `peerDependencies` 中以范围（`"@markedits/markedit": ">=0.1.0 <1.0.0"`）声明宿主版本，而非写死精确版本；
- 每个包有自己的 README、单元测试与 Changeset 版本号。

## 渲染器与解析器

不依赖 Vue 的场景可以直接使用底层导出：

```ts
import { createMarkdownRenderer, createMarkdownBlockParser, createPreviewEngine } from '@markedits/markedit'
import { gfmPlugin } from '@markedits/plugin-gfm'

const renderer = createMarkdownRenderer([gfmPlugin()])
const html = await renderer.render('# Hello\n\n- [x] done') // 完整 HTML 字符串
const parser = createMarkdownBlockParser({ plugins: [gfmPlugin()] })
const blocks = parser.setSource('# Hello\n\n- [x] done', 1) // PreviewBlock[]
```

- `createMarkdownRenderer(plugins, options?)`：创建与 Vue 解耦的 markdown-it 渲染器，返回 `{ md, plugins, parse, renderTokens, render, dispose }`；
- `createMarkdownBlockParser({ plugins })`：创建块级增量解析器，支持 `setSource(doc, version)`、`applyEdit(edit, version)`，以及 `blocks`、`version`、`lineCount` 只读属性；
- `createPreviewEngine({ plugins, preferWorker, onInit, onPatch, onResync, onError })`：创建预览引擎，优先 Web Worker，必要时回退主线程，返回 `{ mode, init, applyEdit, dispose }`；
- `observeVisibility()`：通用 `IntersectionObserver` 可见性工具。

插件使用 `setupMarkdownIt` 会强制本地引擎，因此 `renderer` 与解析器共享同样的插件配置。
