import {
  computed,
  getCurrentScope,
  onScopeDispose,
  ref,
  watch,
  type ComputedRef,
  type Ref,
  type ShallowRef,
} from 'vue'
import type { PreviewBlock, ScrollMetrics } from '../types'

export type { ScrollMetrics }

export interface UseVirtualBlocksOptions {
  blocks: ShallowRef<PreviewBlock[]>
  container: Ref<HTMLElement | null>
  /** Extra pixels rendered above and below the viewport (default 400). */
  overscan?: number
  onScroll?: (metrics: ScrollMetrics) => void
}

export interface VirtualBlockItem {
  block: PreviewBlock
  index: number
  /** Absolute Y offset of the block inside the scroll content. */
  top: number
}

export interface UseVirtualBlocksReturn {
  visibleBlocks: ComputedRef<VirtualBlockItem[]>
  totalHeight: ComputedRef<number>
  setBlockHeight: (id: number, height: number) => void
  /** Approximate top offset (px) of the block containing `line`. */
  getLineTop: (line: number) => number
  /** Scroll the preview container so `line` sits near the top. */
  scrollToLine: (line: number) => void
  /** Subscribe to preview scroll metrics; returns an unsubscribe function. */
  subscribeScroll: (listener: (metrics: ScrollMetrics) => void) => () => void
}

const defaultOverscan = 400

/**
 * Rough height used until a block is mounted and measured. Code blocks keep
 * their source lines; prose is estimated from visible text length (wrapping).
 */
export function estimateBlockHeight(block: PreviewBlock): number {
  const html = block.html
  if (html.startsWith('<pre')) {
    const lines = Math.max(1, block.endLine - block.startLine)
    return Math.max(78, lines * 21 + 70)
  }
  if (html.startsWith('<hr')) return 44
  const sourceLines = Math.max(1, block.endLine - block.startLine)
  const wrappedLines = Math.max(1, Math.ceil(Math.max(block.textLength, 1) / 56))
  return Math.max(44, 28 + Math.max(sourceLines, wrappedLines) * 26)
}

function findFirstIndex(offsets: Float64Array, count: number, y: number): number {
  let lo = 0
  let hi = count - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (offsets[mid + 1]! > y) hi = mid
    else lo = mid + 1
  }
  return lo
}

/** Index of the last block whose top offset is `< y`, or -1 when none. */
function findLastIndex(offsets: Float64Array, count: number, y: number): number {
  if (offsets[0]! >= y) return -1
  let lo = 0
  let hi = count - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (offsets[mid]! < y) lo = mid
    else hi = mid - 1
  }
  return lo
}

/**
 * Virtual scrolling over rendered blocks: only blocks intersecting the
 * viewport (plus a pixel overscan) are mounted. Heights start from estimates,
 * are measured after mount via ResizeObserver (`setBlockHeight`) and cached by
 * block id so scrolling back is stable.
 */
export function useVirtualBlocks(options: UseVirtualBlocksOptions): UseVirtualBlocksReturn {
  const { blocks, container } = options
  const overscan = options.overscan ?? defaultOverscan

  const scrollTop = ref(0)
  const viewportHeight = ref(0)
  const layoutTick = ref(0)
  const heights = new Map<number, number>()
  const scrollListeners = new Set<(metrics: ScrollMetrics) => void>()

  // Drop cached heights of blocks replaced by a patch.
  watch(
    blocks,
    (list) => {
      if (heights.size > 0) {
        const ids = new Set<number>()
        for (const block of list) ids.add(block.id)
        for (const id of heights.keys()) {
          if (!ids.has(id)) heights.delete(id)
        }
      }
      layoutTick.value += 1
    },
    { flush: 'sync' },
  )

  const readLayoutTick = (): number => layoutTick.value

  const layout = computed(() => {
    // Register the invalidation tick; block heights live in a plain Map.
    readLayoutTick()
    const list = blocks.value
    const count = list.length
    const offsets = new Float64Array(count + 1)
    let total = 0
    for (let i = 0; i < count; i += 1) {
      const block = list[i]!
      offsets[i] = total
      total += heights.get(block.id) ?? estimateBlockHeight(block)
    }
    offsets[count] = total
    return { offsets, total, count }
  })

  const totalHeight = computed(() => layout.value.total)

  const visibleRange = computed(() => {
    const { offsets, count } = layout.value
    if (count === 0) return { start: 0, end: 0 }

    const top = scrollTop.value - overscan
    const bottom = scrollTop.value + Math.max(viewportHeight.value, 1) + overscan
    const start = findFirstIndex(offsets, count, top)
    const last = findLastIndex(offsets, count, bottom)
    const end = Math.min(count, Math.max(start, last + 1))
    return { start, end }
  })

  const visibleBlocks = computed<VirtualBlockItem[]>(() => {
    const { start, end } = visibleRange.value
    if (end <= start) return []
    const { offsets } = layout.value
    const list = blocks.value
    const items: VirtualBlockItem[] = []
    for (let i = start; i < end; i += 1) {
      items.push({ block: list[i]!, index: i, top: offsets[i]! })
    }
    return items
  })

  function setBlockHeight(id: number, height: number): void {
    if (!(height > 0)) return
    const rounded = Math.round(height * 2) / 2
    const previous = heights.get(id)
    if (previous !== undefined && Math.abs(previous - rounded) < 0.5) return

    // If blocks above the current scroll anchor change height, keep the
    // viewport anchored to the same block by compensating scrollTop.
    const el = container.value
    let anchorIndex = -1
    let anchorTop = 0
    if (el && scrollTop.value > 0) {
      const { offsets, count } = layout.value
      if (count > 0) {
        anchorIndex = findFirstIndex(offsets, count, scrollTop.value)
        anchorTop = offsets[anchorIndex]!
      }
    }

    heights.set(id, rounded)
    layoutTick.value += 1

    if (el && anchorIndex >= 0) {
      const newTop = layout.value.offsets[anchorIndex] ?? anchorTop
      const delta = newTop - anchorTop
      if (delta !== 0) {
        const nextTop = Math.min(
          Math.max(0, el.scrollTop + delta),
          Math.max(0, el.scrollHeight - el.clientHeight),
        )
        el.scrollTop = nextTop
        scrollTop.value = nextTop
      }
    }
  }

  function findBlockIndexAtLine(line: number): number {
    const list = blocks.value
    if (list.length === 0) return -1
    let lo = 0
    let hi = list.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (list[mid]!.endLine > line) hi = mid
      else lo = mid + 1
    }
    return lo
  }

  function getLineTop(line: number): number {
    const index = findBlockIndexAtLine(line)
    if (index < 0) return 0
    const { offsets, count } = layout.value
    return offsets[Math.min(index, Math.max(0, count - 1))] ?? 0
  }

  function scrollToLine(line: number): void {
    const el = container.value
    if (!el) return
    const target = Math.max(0, getLineTop(line) - 8)
    const maxTop = Math.max(0, el.scrollHeight - el.clientHeight)
    el.scrollTop = Math.min(target, maxTop)
    scrollTop.value = el.scrollTop
  }

  function subscribeScroll(listener: (metrics: ScrollMetrics) => void): () => void {
    scrollListeners.add(listener)
    return () => {
      scrollListeners.delete(listener)
    }
  }

  let cleanup: (() => void) | null = null

  watch(
    container,
    (el) => {
      cleanup?.()
      cleanup = null
      if (!el || typeof window === 'undefined') return

      const onScroll = (): void => {
        scrollTop.value = el.scrollTop
        const metrics: ScrollMetrics = {
          scrollTop: el.scrollTop,
          scrollHeight: el.scrollHeight,
          clientHeight: el.clientHeight,
        }
        options.onScroll?.(metrics)
        for (const listener of scrollListeners) {
          try {
            listener(metrics)
          } catch {
            // Listener errors must not break virtualization or scroll sync.
          }
        }
      }

      let resizeObserver: ResizeObserver | null = null
      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => {
          viewportHeight.value = el.clientHeight
        })
        resizeObserver.observe(el)
      }

      viewportHeight.value = el.clientHeight
      scrollTop.value = el.scrollTop
      el.addEventListener('scroll', onScroll, { passive: true })

      cleanup = () => {
        el.removeEventListener('scroll', onScroll)
        resizeObserver?.disconnect()
      }
    },
    { immediate: true, flush: 'post' },
  )

  if (getCurrentScope()) {
    onScopeDispose(() => {
      cleanup?.()
      cleanup = null
    })
  }

  return {
    visibleBlocks,
    totalHeight,
    setBlockHeight,
    getLineTop,
    scrollToLine,
    subscribeScroll,
  }
}
