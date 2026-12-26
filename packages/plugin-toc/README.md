# @markedits/plugin-toc

Table of contents plugin for [`@markedits/markedit`](https://www.npmjs.com/package/@markedits/markedit) with preview scroll-spy and virtualized navigation.

## Features

- Builds a reactive outline (`items`) from the current preview blocks; works with the
  incremental parser so the TOC updates as headings are added, edited or removed.
- Assigns unique, URL-friendly heading ids (duplicates get `-1`, `-2`, … suffixes,
  CJK text is preserved).
- **Scroll-spy** — `activeId` follows the preview scroll position using block offsets,
  even when the active heading's block is virtualized out of the DOM.
- **Navigate anywhere** — `scrollTo(id)` uses the preview's source-line scroll API, so
  jumping to a heading in a huge document works without the target block being mounted.
- Worker-safe (`onBlocksChange` + `onBlockMount`), no markdown-it hooks.

## Install

```bash
npm install @markedits/markedit @markedits/plugin-toc
```

`@markedits/markedit` and `vue` are peer dependencies.

## Usage

```vue
<script setup lang="ts">
import { computed } from 'vue'
import { MarkdownEditor } from '@markedits/markedit'
import { createTocPlugin } from '@markedits/plugin-toc'
import '@markedits/markedit/style.css'

const toc = createTocPlugin({ levels: [1, 2, 3], scrollOffset: 64 })
const plugins = [toc]
</script>

<template>
  <div class="layout">
    <aside class="toc">
      <button
        v-for="item in toc.items.value"
        :key="item.id"
        :class="['toc-item', `level-${item.level}`, { active: toc.activeId.value === item.id }]"
        @click="toc.scrollTo(item.id)"
      >
        {{ item.text }}
      </button>
    </aside>
    <MarkdownEditor v-model="markdown" :plugins="plugins" />
  </div>
</template>
```

Inside `<script setup>`, Vue unwraps top-level refs, so `toc.items` and
`toc.activeId` can be used directly in the template when `toc` is exposed from
the script (`const toc = createTocPlugin(...)`).

Options:

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `levels` | `number[]` | `[1,2,3,4,5,6]` | Heading levels to include |
| `idPrefix` | `string` | `'markedit-heading-'` | Prefix for generated ids |
| `scrollOffset` | `number` | `64` | Pixels from the top used for active heading detection |

Plugin methods: `items` (`ShallowRef<TocItem[]>`), `activeId` (`Ref<string>`),
`scrollTo(id)`; `TocItem` = `{ id, level, text, line }`.

Helpers exported for custom outline UIs: `extractHeadings`, `slugifyHeading`,
`stripHtml`, `decodeHtmlEntities`.

## Exports & tree-shaking

ESM + CJS + `.d.ts`; `sideEffects: false`.

## Development

```bash
npm run build
npm run test
npm run typecheck
```
