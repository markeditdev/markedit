<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { TocItem } from '@markedits/plugin-toc'

const props = defineProps<{
  items: readonly TocItem[]
  activeId: string
}>()

const emit = defineEmits<{
  (e: 'select', id: string): void
}>()

// Fixed-height virtual list: works for documents with thousands of headings
// without laying out thousands of buttons on every editor keystroke.
const ROW_HEIGHT = 29
const OVERSCAN = 6

const listEl = ref<HTMLElement | null>(null)
const scrollTop = ref(0)
const viewportHeight = ref(360)
let resizeObserver: ResizeObserver | null = null

const range = computed(() => {
  const count = props.items.length
  const start = Math.max(0, Math.floor(scrollTop.value / ROW_HEIGHT) - OVERSCAN)
  const visibleCount = Math.ceil(viewportHeight.value / ROW_HEIGHT) + OVERSCAN * 2
  const end = Math.min(count, start + visibleCount)
  return { start, end, offset: start * ROW_HEIGHT }
})

const visibleItems = computed(() => {
  const { start, end } = range.value
  const result: { item: TocItem; index: number }[] = []
  for (let index = start; index < end; index += 1) {
    result.push({ item: props.items[index]!, index })
  }
  return result
})

const totalHeight = computed(() => props.items.length * ROW_HEIGHT)

function handleScroll(): void {
  if (listEl.value) scrollTop.value = listEl.value.scrollTop
}

watch(
  () => props.activeId,
  (id) => {
    const el = listEl.value
    if (!id || !el) return
    const index = props.items.findIndex((item) => item.id === id)
    if (index < 0) return
    const top = index * ROW_HEIGHT
    const viewTop = el.scrollTop
    const viewBottom = viewTop + el.clientHeight
    if (top < viewTop) el.scrollTop = top
    else if (top + ROW_HEIGHT > viewBottom) el.scrollTop = top + ROW_HEIGHT - el.clientHeight
  },
)

watch(
  () => props.items,
  () => {
    const el = listEl.value
    if (!el) return
    const maxScroll = Math.max(0, totalHeight.value - el.clientHeight)
    if (el.scrollTop > maxScroll) {
      el.scrollTop = maxScroll
      scrollTop.value = maxScroll
    }
  },
)

onMounted(() => {
  const el = listEl.value
  if (!el) return
  viewportHeight.value = el.clientHeight || 360
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      if (listEl.value) viewportHeight.value = listEl.value.clientHeight
    })
    resizeObserver.observe(el)
  }
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
})
</script>

<template>
  <aside class="toc-panel" aria-label="Table of contents">
    <div class="toc-header">
      <span class="toc-title">Outline</span>
      <span class="toc-count">{{ items.length }}</span>
    </div>
    <nav ref="listEl" class="toc-list" @scroll.passive="handleScroll">
      <div v-if="items.length > 0" class="toc-spacer" :style="{ height: `${totalHeight}px` }">
        <div class="toc-window" :style="{ transform: `translateY(${range.offset}px)` }">
          <button
            v-for="{ item, index } in visibleItems"
            :key="item.id"
            type="button"
            class="toc-item"
            :class="[`level-${item.level}`, { active: item.id === activeId }]"
            :title="item.text"
            :style="{ height: `${ROW_HEIGHT - 1}px` }"
            :data-index="index"
            @click="emit('select', item.id)"
          >
            {{ item.text }}
          </button>
        </div>
      </div>
      <p v-else class="toc-empty">Add headings to build an outline.</p>
    </nav>
  </aside>
</template>

<style scoped>
.toc-panel {
  position: absolute;
  top: 14px;
  bottom: 14px;
  left: 18px;
  z-index: 1;
  display: flex;
  flex-direction: column;
  width: 232px;
  min-height: 0;
  overflow: hidden;
  border: 1px solid var(--mk-border);
  border-radius: 10px;
  background: var(--mk-surface);
  contain: layout paint style;
}

.toc-header {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px 10px;
  border-bottom: 1px solid var(--mk-border-muted);
}

.toc-title {
  color: var(--mk-fg);
  font-size: 12px;
  font-weight: 650;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.toc-count {
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--mk-toolbar-bg);
  color: var(--mk-muted);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.toc-list {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  padding: 8px;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.toc-spacer {
  position: relative;
  width: 100%;
}

.toc-window {
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
  will-change: transform;
}

.toc-item {
  position: relative;
  display: block;
  width: 100%;
  padding: 0 10px;
  overflow: hidden;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--mk-muted);
  font-size: 12.5px;
  line-height: 1;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.12s ease, color 0.12s ease;
}

.toc-item:hover {
  background: var(--mk-toolbar-hover);
  color: var(--mk-fg);
}

.toc-item.level-2 {
  padding-left: 20px;
}

.toc-item.level-3 {
  padding-left: 32px;
  font-size: 12px;
}

.toc-item.level-4 {
  padding-left: 44px;
  font-size: 11.5px;
}

.toc-item.active {
  background: color-mix(in srgb, var(--mk-accent) 12%, transparent);
  color: var(--mk-accent);
  font-weight: 600;
}

.toc-item.active::before {
  content: '';
  position: absolute;
  top: 6px;
  bottom: 6px;
  left: 0;
  width: 2px;
  border-radius: 2px;
  background: var(--mk-accent);
}

.toc-item:focus-visible {
  outline: 2px solid var(--mk-accent);
  outline-offset: -2px;
}

.toc-empty {
  margin: 12px 8px;
  color: var(--mk-muted);
  font-size: 12px;
  line-height: 1.6;
}

@media (max-width: 860px) {
  .toc-panel {
    display: none;
  }
}
</style>
