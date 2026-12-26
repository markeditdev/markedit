# @markedits/markedit

[![npm](https://img.shields.io/npm/v/@markedits/markedit.svg)](https://www.npmjs.com/package/@markedits/markedit)
[![CI](https://github.com/markeditdev/markedit/actions/workflows/ci.yml/badge.svg)](https://github.com/markeditdev/markedit/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

Vue 3 Markdown editor built on **CodeMirror 6**, **markdown-it**, **Pinia** and **CSS variables**.  
Designed for large documents: block-level incremental parsing, Web Worker rendering, virtualized preview scrolling and a standalone plugin ecosystem.

- Documentation: <https://markeditdev.github.io/markedit/>
- Repository: <https://github.com/markeditdev/markedit>
- npm organization: <https://www.npmjs.com/org/markedits>

> The unscoped npm name `markedit` is rejected by the registry as too similar to an existing package, so the main package is published as `@markedits/markedit`.

## Features

- **CodeMirror 6 editor** with toolbar, keyboard shortcuts and bidirectional proportional scroll sync.
- **Standalone `MdPreview`** with block-level virtual scrolling; usable without the editor and even without Pinia.
- **Large-document performance**: incremental block parsing, Web Worker rendering with automatic main-thread fallback, lazy viewport hooks (`whenVisible`), and incremental word/line statistics.
- **CSS-variable themes**: light / dark / auto modes with runtime switching and persistence.
- **Composables**: `useEditor`, `usePreview`, `useVirtualBlocks`, `useToolbar`, `useShortcuts`, `useTheme`, `useScrollSync`.
- **Plugin contract**: `setupMarkdownIt`, `transformHtml`, `onBlocksChange`, `onBlockMount`, `editorExtensions`, `dispose`.

## Install

```bash
npm install @markedits/markedit pinia vue
```

Requirements: Node.js >= 20.19, Vue >= 3.4, Pinia ^2.1 or ^3.

## Quick start

```ts
// main.ts
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'

createApp(App).use(createPinia()).mount('#app')
```

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { MarkdownEditor } from '@markedits/markedit'
import '@markedits/markedit/style.css'
import { gfmPlugin } from '@markedits/plugin-gfm'
import { highlightPlugin } from '@markedits/plugin-highlight'

const markdown = ref('# Hello markedit')
const plugins = [gfmPlugin(), highlightPlugin()]
</script>

<template>
  <MarkdownEditor v-model="markdown" :plugins="plugins" height="640px" />
</template>
```

### Standalone preview

```vue
<script setup lang="ts">
import { MdPreview } from '@markedits/markedit'
import '@markedits/markedit/style.css'
</script>

<template>
  <MdPreview source="# Rendered without an editor" theme="auto" />
</template>
```

## MarkdownEditor

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `modelValue` | `string` | — | Markdown content (`v-model`) |
| `plugins` | `MarkeditPlugin[]` | `[]` | Plugins to enable |
| `theme` | `'light' \| 'dark' \| 'auto'` | store value | Controlled theme |
| `height` | `string` | `'640px'` | Container height |
| `placeholder` | `string` | `'Start writing Markdown…'` | Empty-state placeholder |
| `toolbar` | `boolean` | `true` | Show the formatting toolbar |
| `scrollSync` | `boolean` | `true` | Toggle bidirectional scroll sync |
| `readOnly` | `boolean` | `false` | Read-only mode |
| `worker` | `boolean` | `true` | Render in a Web Worker (`false` forces the main thread) |

Events: `update:modelValue`, `change`, `save` (`Mod+S`).  
Exposed methods: `focus()`, `getView()`, `getValue()`, `setValue(value)`, `scrollPreviewToLine(line)`.

## MdPreview

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `source` | `string` | — | Full Markdown source; falls back to the editor channel or Pinia store |
| `plugins` | `MarkeditPlugin[]` | `[]` | Plugins to enable |
| `theme` | `'light' \| 'dark' \| 'auto'` | inherited | Local theme override |
| `worker` | `boolean` | `true` | Render in a Web Worker |
| `overscan` | `number` | `400` | Extra pixels rendered around the viewport |

Exposed methods: `getElement()`, `scrollTo(top)`, `scrollToSourceLine(line)`.

## Official plugins

Every plugin is an independent package under the `@markedits` scope, shipped as ESM + CJS + `.d.ts` with `sideEffects: false` and lazy heavy dependencies.

| Package | Description |
| --- | --- |
| [`@markedits/plugin-gfm`](https://www.npmjs.com/package/@markedits/plugin-gfm) | Task lists; tables and strikethrough from markdown-it core |
| [`@markedits/plugin-highlight`](https://www.npmjs.com/package/@markedits/plugin-highlight) | Lazy Shiki highlighting with `vitesse-light` / `vitesse-dark` dual themes |
| [`@markedits/plugin-math`](https://www.npmjs.com/package/@markedits/plugin-math) | Lazy KaTeX rendering for `$...$` and `$$...$$` |
| [`@markedits/plugin-mermaid`](https://www.npmjs.com/package/@markedits/plugin-mermaid) | Mermaid diagrams, dynamically imported only when a diagram block is visible |
| [`@markedits/plugin-upload`](https://www.npmjs.com/package/@markedits/plugin-upload) | Drag & drop / paste upload, inline progress and XHR uploader |
| [`@markedits/plugin-toc`](https://www.npmjs.com/package/@markedits/plugin-toc) | Reactive table of contents with scroll-spy and virtualized navigation |

```bash
npm install @markedits/plugin-gfm @markedits/plugin-highlight \
  @markedits/plugin-math @markedits/plugin-mermaid \
  @markedits/plugin-upload @markedits/plugin-toc
```

```ts
import { gfmPlugin } from '@markedits/plugin-gfm'
import { highlightPlugin } from '@markedits/plugin-highlight'
import { mathPlugin } from '@markedits/plugin-math'
import { mermaidPlugin } from '@markedits/plugin-mermaid'
import { uploadPlugin, createXhrUploader } from '@markedits/plugin-upload'
import { createTocPlugin } from '@markedits/plugin-toc'
import 'katex/dist/katex.min.css'

const toc = createTocPlugin({ levels: [1, 2, 3] })
const plugins = [
  gfmPlugin(),
  highlightPlugin(),
  mathPlugin(),
  mermaidPlugin(),
  uploadPlugin({ onUpload: createXhrUploader({ url: '/api/upload' }) }),
  toc,
]
```

## Theming and shortcuts

All styles consume `--mk-*` CSS variables and switch through `data-markedit-theme="light|dark"`:

```ts
import { useTheme } from '@markedits/markedit'

const { mode, resolved, setMode, toggle } = useTheme()
setMode('auto') // 'light' | 'dark' | 'auto', persisted in localStorage
toggle()
```

| Shortcut | Action |
| --- | --- |
| `Mod+B` / `Mod+I` | Bold / italic |
| `Mod+Shift+X` | Strikethrough |
| `Mod+\`` | Inline code |
| `Mod+K` | Insert link |
| `Mod+Shift+C` | Code block |
| `Mod+S` | Emit `save` event and prevent the browser save dialog |

## Plugin API

```ts
interface MarkeditPlugin {
  name: string
  setupMarkdownIt?: (md: MarkdownIt) => void
  transformHtml?: (html: string, markdown: string, block?: PreviewBlock) => string
  onBlocksChange?: (blocks: readonly PreviewBlock[], ctx: PreviewContext) => void
  onBlockMount?: (el: HTMLElement, block: PreviewBlock, ctx: BlockMountContext) => void | (() => void)
  editorExtensions?: () => Extension | Extension[]
  dispose?: () => void
}
```

`onBlockMount` receives `ctx.whenVisible(callback)` so expensive work (syntax highlighting, math, diagrams) only runs when the block enters the viewport. `PreviewContext` exposes `previewRoot`, `getBlocks()`, `scrollToLine(line)`, `getLineTop(line)` and `onPreviewScroll(listener)`.

## Links

- [Full documentation](https://markeditdev.github.io/markedit/)
- [Quick start](https://markeditdev.github.io/markedit/guide/getting-started)
- [Performance and large documents](https://markeditdev.github.io/markedit/guide/performance)
- [Composables reference](https://markeditdev.github.io/markedit/api/composables)
- [Contributing guide](https://github.com/markeditdev/markedit/blob/main/CONTRIBUTING.md)

## License

[MIT](./LICENSE)
