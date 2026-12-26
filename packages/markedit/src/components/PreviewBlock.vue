<script setup lang="ts">
import { inject, onBeforeUnmount, onMounted, ref } from 'vue'
import { PreviewRootKey } from '../core/keys'
import { observeVisibility } from '../core/visibility'
import type { BlockMountContext, MarkeditPlugin, PreviewBlock, ResolvedTheme } from '../types'
import styles from './PreviewBlock.module.css'

const props = defineProps<{
  block: PreviewBlock
  top: number
  plugins: MarkeditPlugin[]
  theme: ResolvedTheme
}>()

const emit = defineEmits<{
  (e: 'resize', id: number, height: number): void
}>()

const rootEl = ref<HTMLElement | null>(null)
const contentEl = ref<HTMLElement | null>(null)
const previewContext = inject(PreviewRootKey, null)

let resizeObserver: ResizeObserver | null = null
let unmountCleanups: (() => void)[] = []

onMounted(() => {
  const el = rootEl.value
  if (!el) return

  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      const height = el.getBoundingClientRect().height
      if (height > 0) emit('resize', props.block.id, height)
    })
    resizeObserver.observe(el)
  }
  const initialHeight = el.getBoundingClientRect().height
  if (initialHeight > 0) emit('resize', props.block.id, initialHeight)

  const content = contentEl.value
  if (!content) return

  const visibilityCleanups: (() => void)[] = []
  const context: BlockMountContext = {
    theme: props.theme,
    previewRoot: previewContext?.previewRoot ?? null,
    getBlocks: () => previewContext?.getBlocks() ?? [],
    scrollToLine: (line: number) => previewContext?.scrollToLine(line),
    getLineTop: (line: number) => previewContext?.getLineTop(line) ?? 0,
    onPreviewScroll: (listener) =>
      previewContext?.onPreviewScroll(listener) ?? (() => {}),
    whenVisible(callback) {
      const cleanup = observeVisibility(
        content,
        previewContext?.previewRoot ?? null,
        callback,
      )
      visibilityCleanups.push(cleanup)
      return cleanup
    },
  }

  for (const plugin of props.plugins) {
    if (!plugin.onBlockMount) continue
    try {
      const cleanup = plugin.onBlockMount(content, props.block, context)
      if (typeof cleanup === 'function') unmountCleanups.push(cleanup)
    } catch (error) {
      console.error(`[markedit] plugin "${plugin.name}" onBlockMount failed`, error)
    }
  }
  unmountCleanups.push(() => {
    for (const cleanup of visibilityCleanups) cleanup()
  })
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  resizeObserver = null
  for (const cleanup of unmountCleanups) {
    try {
      cleanup()
    } catch {
      // Ignore plugin cleanup errors during unmount.
    }
  }
  unmountCleanups = []
})
</script>

<template>
  <div
    ref="rootEl"
    :class="[styles.block, 'markedit-block']"
    :data-block-id="props.block.id"
    :data-start-line="props.block.startLine"
    :style="{ transform: `translateY(${props.top}px)` }"
  >
    <div
      ref="contentEl"
      :class="[styles.content, 'markedit-preview-content']"
      v-html="props.block.html"
    />
  </div>
</template>
