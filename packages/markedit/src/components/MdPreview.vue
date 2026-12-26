<script setup lang="ts">
import { computed, inject, onBeforeUnmount, provide, ref, watch } from 'vue'
import { EditChannelKey, PreviewRootKey } from '../core/keys'
import { usePreview } from '../composables/usePreview'
import { useTheme } from '../composables/useTheme'
import { useVirtualBlocks } from '../composables/useVirtualBlocks'
import { tryUseMarkeditStore } from '../stores/context'
import type { MarkeditPlugin, PreviewContext, ThemeMode } from '../types'
import PreviewBlock from './PreviewBlock.vue'
import styles from './MdPreview.module.css'

const props = withDefaults(
  defineProps<{
    /** Markdown source. When omitted, the editor's incremental channel or the shared Pinia store is used. */
    source?: string
    plugins?: MarkeditPlugin[]
    /** Overrides the theme for this preview subtree. */
    theme?: ThemeMode
    /** Render in a Web Worker. `false` forces the main-thread incremental renderer. */
    worker?: boolean
    /** Extra pixels of blocks rendered above/below the viewport. */
    overscan?: number
  }>(),
  { overscan: 400 },
)

const emit = defineEmits<{
  (e: 'scroll', payload: { scrollTop: number; scrollHeight: number; clientHeight: number }): void
}>()

const EMPTY_PLUGINS: MarkeditPlugin[] = []

const container = ref<HTMLElement | null>(null)
const store = tryUseMarkeditStore()

const { resolved: resolvedTheme } = useTheme({ target: container, mode: () => props.theme })

const plugins = computed(() => props.plugins ?? EMPTY_PLUGINS)
const injectedChannel = inject(EditChannelKey, null)
const editSource = props.source === undefined ? (injectedChannel ?? undefined) : undefined
const source =
  props.source !== undefined
    ? computed(() => props.source as string)
    : editSource
      ? undefined
      : computed(() => store?.markdown ?? '')

const { blocks, mode, isRendering, error } = usePreview({
  source,
  editSource,
  plugins,
  worker: () => props.worker,
})

const { visibleBlocks, totalHeight, setBlockHeight, getLineTop, scrollToLine, subscribeScroll } =
  useVirtualBlocks({
    blocks,
    container,
    overscan: props.overscan,
    onScroll: (metrics) => emit('scroll', metrics),
  })

const previewContext: PreviewContext = {
  get previewRoot() {
    return container.value
  },
  getBlocks: () => blocks.value,
  scrollToLine,
  getLineTop,
  onPreviewScroll: subscribeScroll,
}
provide(PreviewRootKey, previewContext)

// Notify plugins whenever the block list changes (init, patches, plugin swap).
const stopBlocksWatch = watch(
  [blocks, plugins],
  ([list, pluginList]) => {
    for (const plugin of pluginList) {
      if (!plugin.onBlocksChange) continue
      try {
        plugin.onBlocksChange(list, previewContext)
      } catch (error) {
        console.error(`[markedit] plugin "${plugin.name}" onBlocksChange failed`, error)
      }
    }
  },
  { immediate: true },
)
onBeforeUnmount(stopBlocksWatch)

// `onBlockMount` plugins may mutate block DOM in place (Shiki, KaTeX, Mermaid).
// When the plugin list changes, remount visible blocks so stale DOM from a
// removed plugin is replaced by the fresh `html`.
const pluginEpoch = ref(0)
watch(plugins, () => {
  pluginEpoch.value += 1
})

const errorMessage = computed(() =>
  error.value instanceof Error ? error.value.message : String(error.value ?? ''),
)

function getElement(): HTMLElement | null {
  return container.value
}

function scrollTo(top: number): void {
  if (container.value) container.value.scrollTop = top
}

function scrollToSourceLine(line: number): void {
  scrollToLine(line)
}

defineExpose({ getElement, scrollTo, scrollToSourceLine })
</script>

<template>
  <div
    ref="container"
    :class="[styles.preview, 'markedit-preview']"
    :data-preview-mode="mode"
    :data-total-blocks="blocks.length"
    :data-rendered-blocks="visibleBlocks.length"
    :aria-busy="isRendering"
  >
    <div v-if="error" :class="styles.error" role="alert">
      Failed to render preview: {{ errorMessage }}
    </div>
    <div v-else :class="styles.sizer" :style="{ height: `${totalHeight}px` }">
      <PreviewBlock
        v-for="item in visibleBlocks"
        :key="`${item.block.id}:${pluginEpoch}`"
        :block="item.block"
        :top="item.top"
        :plugins="plugins"
        :theme="resolvedTheme"
        @resize="setBlockHeight"
      />
    </div>
  </div>
</template>
