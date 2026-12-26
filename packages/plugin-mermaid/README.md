# @markedits/plugin-mermaid

Mermaid diagram plugin for [`@markedits/markedit`](https://www.npmjs.com/package/@markedits/markedit).

## Features

- ```mermaid` fenced code blocks are rendered as SVG diagrams.
- **Dynamic import only** — `import('mermaid')` happens inside the visibility
  callback, only after a real mermaid block is detected *and* scrolls into the
  viewport. Documents without mermaid fences never download Mermaid.
- **Worker-safe** — uses `onBlockMount` + `ctx.whenVisible`, so markedit's
  Worker engine and virtual scrolling stay enabled and offscreen blocks are
  ignored.
- Follows the markedit light/dark theme by default (`theme: 'auto'`), with a
  dedicated error box if Mermaid fails to parse a diagram.

## Install

```bash
npm install @markedits/markedit @markedits/plugin-mermaid
```

`mermaid` is a dependency of this package and is kept in a separate async
chunk by your bundler.

## Usage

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

Options:

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `theme` | `'auto' \| 'default' \| 'dark' \| 'forest' \| 'neutral' \| 'base'` | `'auto'` | Mermaid theme; `auto` maps markedit dark → `dark`, light → `default` |
| `securityLevel` | `'strict' \| 'loose' \| 'antiscript' \| 'sandbox'` | `'strict'` | Forwarded to `mermaid.initialize` |
| `mermaidConfig` | `Record<string, unknown>` | — | Extra Mermaid configuration |

Detection helpers:

```ts
import { findMermaidBlocks, isMermaidClassName } from '@markedits/plugin-mermaid'
```

## Exports & tree-shaking

ESM + CJS + `.d.ts`; `sideEffects: false`; Mermaid is referenced only through a
dynamic import inside the render function.

## Development

```bash
npm run build
npm run test
npm run typecheck
```
