# @markedits/plugin-math

KaTeX math plugin for [`@markedits/markedit`](https://www.npmjs.com/package/@markedits/markedit), designed to keep large documents fast.

## Features

- Renders `$...$` inline math and `$$...$$` display math with [KaTeX](https://katex.org/).
- **Lazy** — KaTeX is dynamically imported only when a mounted math block actually becomes visible (`ctx.whenVisible`). Blocks outside the viewport never trigger a KaTeX load.
- **Worker-safe** — uses `onBlockMount` instead of `setupMarkdownIt`, so markedit's Web Worker engine and incremental block parsing stay active.
- Skips `pre`, `code`, `kbd`, `script`, `style`, `svg` and existing `.katex` output; escaped dollars (`\$`) and currency-like text are left alone.

## Install

```bash
npm install @markedits/markedit @markedits/plugin-math
```

## Stylesheet

KaTeX ships its CSS and fonts in the `katex` package. Import it once in your app:

```ts
import 'katex/dist/katex.min.css'
```

## Usage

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

Options:

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `inline` | `boolean` | `true` | Enable `$...$` |
| `display` | `boolean` | `true` | Enable `$$...$$` |
| `throwOnError` | `boolean` | `false` | Throw on invalid TeX instead of rendering the error |
| `katexOptions` | `KatexOptions` | — | Extra options forwarded to KaTeX (`macros`, `trust`, …) |

Low-level helpers are exported for custom pipelines:

```ts
import { splitMathText, renderMathInElement, hasMathInElement } from '@markedits/plugin-math'

splitMathText('Euler: $e^{i\\pi}$')
await renderMathInElement(document.querySelector('.content')!)
```

## Exports & tree-shaking

ESM + CJS + `.d.ts`; `sideEffects: false`; `katex` is loaded via dynamic `import()` only.

## Development

```bash
npm run build
npm run test
npm run typecheck
```
