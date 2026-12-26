# @markedits/plugin-gfm

GitHub Flavored Markdown support for [`@markedits/markedit`](https://www.npmjs.com/package/@markedits/markedit). Tree-shakable, zero side effects, keeps markedit's Worker rendering path active.

## Features

- **Tables & strikethrough** — provided by markdown-it's built-in default preset; this plugin does **not** install a duplicate table or strikethrough package.
- **Task lists** — `- [ ] todo` / `- [x] done` are rendered with [`markdown-it-task-lists`](https://www.npmjs.com/package/markdown-it-task-lists). Only blocks that actually contain task items are re-rendered on the main thread via `transformHtml`, so the rest of the document stays in the Web Worker.

## Install

```bash
npm install @markedits/markedit @markedits/plugin-gfm
```

`@markedits/markedit` and `markdown-it` (v14) are peer dependencies.

## Usage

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

Options:

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `taskLists` | `boolean` | `true` | Render `[ ]` / `[x]` list items as checkboxes |

## Examples

```ts
import { gfmPlugin, hasTaskList, renderTaskListBlock } from '@markedits/plugin-gfm'

const plugin = gfmPlugin({ taskLists: true })
hasTaskList('- [x] done') // true
renderTaskListBlock('- [x] done') // HTML with checkbox
```

The plugin emits the standard `markdown-it-task-lists` classes (`contains-task-list`, `task-list-item`, `task-list-item-checkbox`), which markedit's base styles already format.

## Tree-shaking & exports

- ESM (`dist/index.js`), CJS (`dist/index.cjs`) and TypeScript declarations (`dist/index.d.ts`).
- `sideEffects: false`; only `gfmPlugin` pulls in `markdown-it-task-lists`.
- `peerDependencies`: `@markedits/markedit` uses a range (`>=0.1.1 <1.0.0`), never a hard-coded exact version.

## Development

```bash
npm run build      # tsup → dist (ESM + CJS + d.ts)
npm run test       # vitest
npm run typecheck  # tsc --noEmit
```
