# @markedits/plugin-highlight

Shiki syntax highlighting for [`@markedits/markedit`](https://www.npmjs.com/package/@markedits/markedit), built for large documents.

## Highlights

- **Lazy & viewport-aware** — Shiki and language grammars are dynamically imported only when a code block becomes visible (`ctx.whenVisible`). Blocks outside the viewport are never highlighted ahead of time. Worker rendering stays active.
- **Themes** — dual-theme output with `vitesse-light` / `vitesse-dark`; switching markedit's theme updates highlighted code instantly through CSS variables, without re-highlighting.
- **On-demand languages** — ~30 common fence aliases (ts, tsx, js, python, go, rust, bash, json, vue, sql, …) mapped to Shiki grammars loaded per language.
- **Low-level markdown-it integration** — `createMarkdownItHighlightPlugin(highlighter)` uses `@shikijs/markdown-it/core` `fromHighlighter`; `setupMarkdownItAsyncHighlight(md)` targets `markdown-it-async` via `@shikijs/markdown-it/async`.

## Install

```bash
npm install @markedits/markedit @markedits/plugin-highlight
```

`@markedits/markedit` and `markdown-it` are peer dependencies. `shiki`, `@shikijs/markdown-it` and `markdown-it-async` are dependencies of the plugin.

## Usage (recommended, lazy + Worker-safe)

```vue
<script setup lang="ts">
import { MarkdownEditor } from '@markedits/markedit'
import { highlightPlugin } from '@markedits/plugin-highlight'
import '@markedits/markedit/style.css'

const plugins = [highlightPlugin()]
</script>

<template>
  <MarkdownEditor v-model="markdown" :plugins="plugins" />
</template>
```

Options:

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `maxLength` | `number` | `100000` | Skip highlighting code longer than this |
| `defaultLanguage` | `string` | — | Language for fences without an info string |
| `preload` | `string[]` | — | Reserved for preloading languages |

```ts
import { highlightToHtml, resolveLanguage } from '@markedits/plugin-highlight'

resolveLanguage('ts') // 'typescript'
await highlightToHtml('const x = 1', 'ts') // Shiki HTML with vitesse-light/dark vars
```

### Bundle-size-sensitive setup

Use Shiki's core API directly through the plugin; the plugin only imports
`shiki/core`, `shiki/engine/javascript`, `@shikijs/themes/*` and individual
`@shikijs/langs/*` modules dynamically. No full Shiki bundle is pulled in.

### Low-level markdown-it mode

Use this only when static HTML must already contain highlighted code (Switching
to the main-thread engine because `setupMarkdownIt` is declared):

```ts
import { createMarkdownItHighlightPlugin, getHighlighter } from '@markedits/plugin-highlight'
import { fromHighlighter } from '@shikijs/markdown-it/core' // used internally too

const highlighter = await getHighlighter()
const plugins = [createMarkdownItHighlightPlugin(highlighter)]
```

For async markdown-it pipelines (`markdown-it-async`):

```ts
import { setupMarkdownItAsyncHighlight } from '@markedits/plugin-highlight'
await setupMarkdownItAsyncHighlight(mdAsync)
```

## Exports & tree-shaking

ESM + CJS + `.d.ts`, `sideEffects: false`, peer range `@markedits/markedit >=0.1.1 <1.0.0`.

## Development

```bash
npm run build
npm run test
npm run typecheck
```
