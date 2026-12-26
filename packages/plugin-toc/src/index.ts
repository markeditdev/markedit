import { ref, shallowRef, type Ref, type ShallowRef } from 'vue'
import type { MarkeditPlugin, PreviewBlock, PreviewContext, ScrollMetrics } from '@markedits/markedit'

export interface TocItem {
  /** Heading element id assigned inside the preview. */
  id: string
  /** Heading level 1–6. */
  level: number
  /** Plain text of the heading. */
  text: string
  /** 0-based source line of the block containing this heading. */
  line: number
}

export interface TocPluginOptions {
  /** Heading levels to include (default all: 1–6). */
  levels?: number[]
  /** Prefix for generated heading ids (default `'markedit-heading-'`). */
  idPrefix?: string
  /** Pixels from the top used to decide the active heading (default 64). */
  scrollOffset?: number
}

export interface TocPlugin extends MarkeditPlugin {
  /** Reactive outline derived from the current preview blocks. */
  readonly items: ShallowRef<TocItem[]>
  /** Id of the heading currently active while scrolling the preview. */
  readonly activeId: Ref<string>
  /** Scroll the preview to the heading with the given id. */
  scrollTo(id: string): void
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
}

/** Decodes the common HTML entities emitted by markdown-it. */
export function decodeHtmlEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === '#') {
      const isHex = entity[1]?.toLowerCase() === 'x'
      const code = Number.parseInt(entity.slice(isHex ? 2 : 1), isHex ? 16 : 10)
      if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) return String.fromCodePoint(code)
      return match
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match
  })
}

/** Strips HTML tags and decodes entities to produce heading text. */
export function stripHtml(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim()
}

/** Converts heading text into a URL-friendly slug (keeps CJK characters). */
export function slugifyHeading(text: string): string {
  const slug = text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug || 'section'
}

export interface ExtractedHeading {
  level: number
  text: string
}

/** Extracts filtered heading descriptors from rendered block HTML. */
export function extractHeadings(html: string, levels: ReadonlySet<number>): ExtractedHeading[] {
  const headings: ExtractedHeading[] = []
  const pattern = /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi
  let match: RegExpExecArray | null
  while ((match = pattern.exec(html))) {
    const level = Number(match[1])
    if (!levels.has(level)) continue
    const text = stripHtml(match[2] ?? '')
    if (!text) continue
    headings.push({ level, text })
  }
  return headings
}

function uniqueId(
  text: string,
  used: Map<string, number>,
  prefix: string,
): string {
  const base = `${prefix}${slugifyHeading(text)}`
  const count = used.get(base) ?? 0
  used.set(base, count + 1)
  return count === 0 ? base : `${base}-${count}`
}

/**
 * Table of contents plugin.
 *
 * Builds a reactive outline from every block (`onBlocksChange`), assigns
 * unique heading ids when blocks mount, tracks the active heading while the
 * preview scrolls (`onPreviewScroll` + `ctx.getLineTop`) and scrolls the
 * virtualized preview to a heading via `ctx.scrollToLine` — even when that
 * block is currently unmounted.
 */
export function createTocPlugin(options: TocPluginOptions = {}): TocPlugin {
  const levels = new Set(options.levels ?? [1, 2, 3, 4, 5, 6])
  const prefix = options.idPrefix ?? 'markedit-heading-'
  const scrollOffset = options.scrollOffset ?? 64

  const items = shallowRef<TocItem[]>([])
  const activeId = ref('')

  let context: PreviewContext | null = null
  let unsubscribe: (() => void) | null = null
  let lastScrollTop = 0
  let headingIdsByBlock = new Map<number, string[]>()
  const headingCache = new Map<number, { html: string; headings: ExtractedHeading[] }>()

  function updateActive(scrollTop: number): void {
    lastScrollTop = scrollTop
    const list = items.value
    if (!context || list.length === 0) {
      if (activeId.value !== '') activeId.value = ''
      return
    }
    const threshold = scrollTop + scrollOffset
    let current = list[0]!.id
    for (const item of list) {
      if (context.getLineTop(item.line) <= threshold) current = item.id
      else break
    }
    if (activeId.value !== current) activeId.value = current
  }

  const plugin: TocPlugin = {
    name: '@markedits/plugin-toc',
    items,
    activeId,

    onBlocksChange(blocks: readonly PreviewBlock[], previewContext: PreviewContext) {
      context = previewContext
      if (!unsubscribe) {
        unsubscribe = previewContext.onPreviewScroll((metrics: ScrollMetrics) => {
          updateActive(metrics.scrollTop)
        })
      }
      const used = new Map<string, number>()
      const nextItems: TocItem[] = []
      const idMap = new Map<number, string[]>()
      const nextCache = new Map<number, { html: string; headings: ExtractedHeading[] }>()
      for (const block of blocks) {
        let cached = headingCache.get(block.id)
        if (!cached || cached.html !== block.html) {
          cached = { html: block.html, headings: extractHeadings(block.html, levels) }
        }
        nextCache.set(block.id, cached)
        if (cached.headings.length === 0) continue
        const ids: string[] = []
        for (const heading of cached.headings) {
          const id = uniqueId(heading.text, used, prefix)
          ids.push(id)
          nextItems.push({
            id,
            level: heading.level,
            text: heading.text,
            line: block.startLine,
          })
        }
        idMap.set(block.id, ids)
      }
      headingCache.clear()
      for (const [id, entry] of nextCache) headingCache.set(id, entry)
      headingIdsByBlock = idMap
      const previous = items.value
      let changed = previous.length !== nextItems.length
      if (!changed) {
        for (let i = 0; i < nextItems.length; i += 1) {
          const next = nextItems[i]!
          const prev = previous[i]!
          if (
            next.id !== prev.id ||
            next.text !== prev.text ||
            next.line !== prev.line ||
            next.level !== prev.level
          ) {
            changed = true
            break
          }
        }
      }
      if (changed) items.value = nextItems
      updateActive(lastScrollTop)
    },

    onBlockMount(el, block) {
      const ids = headingIdsByBlock.get(block.id)
      if (!ids || ids.length === 0) return
      const headings = el.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,h6')
      let index = 0
      for (const heading of headings) {
        const level = Number(heading.tagName.slice(1))
        if (!levels.has(level)) continue
        const id = ids[index]
        index += 1
        if (id) heading.id = id
      }
    },

    scrollTo(id: string) {
      const item = items.value.find((entry) => entry.id === id)
      if (!item || !context) return
      context.scrollToLine(item.line)
      activeId.value = id
    },

    dispose() {
      unsubscribe?.()
      unsubscribe = null
      context = null
      headingIdsByBlock.clear()
      headingCache.clear()
      items.value = []
      activeId.value = ''
    },
  }

  return plugin
}
