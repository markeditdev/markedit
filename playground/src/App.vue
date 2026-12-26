<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { MarkdownEditor, useMarkeditStore, useTheme } from '@markedits/markedit'
import type { MarkeditPlugin, ThemeMode } from '@markedits/markedit'
import { gfmPlugin } from '@markedits/plugin-gfm'
import { highlightPlugin } from '@markedits/plugin-highlight'
import { mathPlugin } from '@markedits/plugin-math'
import { mermaidPlugin } from '@markedits/plugin-mermaid'
import { uploadPlugin } from '@markedits/plugin-upload'
import { createTocPlugin } from '@markedits/plugin-toc'
import { generateMarkdown } from './generate'
import { externalLinksPlugin } from './plugins/externalLinks'
import { createDemoUploadHandler } from './plugins/demoUpload'
import { initialMarkdown } from './sample'
import TocPanel from './components/TocPanel.vue'

type FeatureId = 'gfm' | 'highlight' | 'math' | 'mermaid' | 'upload' | 'toc' | 'externalLinks'

interface FeatureDefinition {
  id: FeatureId
  label: string
  description: string
  tag: string
}

const params = new URLSearchParams(window.location.search)
const initialLines = Number(params.get('lines') ?? '0')
const pluginsEnabled = params.get('plugins') !== 'none'

const { mode, setMode } = useTheme()
const store = useMarkeditStore()
const markdown = ref(initialLines > 0 ? generateMarkdown(initialLines) : initialMarkdown)
const saved = ref(false)
let savedTimer: number | undefined

const features = reactive<Record<FeatureId, boolean>>({
  gfm: pluginsEnabled,
  highlight: pluginsEnabled,
  math: pluginsEnabled,
  mermaid: pluginsEnabled,
  upload: pluginsEnabled,
  toc: pluginsEnabled,
  externalLinks: pluginsEnabled,
})

const featureDefinitions: FeatureDefinition[] = [
  {
    id: 'gfm',
    label: 'GFM',
    tag: '@markedits/plugin-gfm',
    description: '任务列表、表格与删除线',
  },
  {
    id: 'highlight',
    label: 'Syntax highlight',
    tag: '@markedits/plugin-highlight',
    description: 'Shiki 双主题，可见时才高亮',
  },
  {
    id: 'math',
    label: 'Math',
    tag: '@markedits/plugin-math',
    description: 'KaTeX 行内与块级公式',
  },
  {
    id: 'mermaid',
    label: 'Mermaid',
    tag: '@markedits/plugin-mermaid',
    description: '检测到图表代码块才加载',
  },
  {
    id: 'upload',
    label: 'Upload',
    tag: '@markedits/plugin-upload',
    description: '拖拽 / 粘贴上传与进度条',
  },
  {
    id: 'toc',
    label: 'Outline (TOC)',
    tag: '@markedits/plugin-toc',
    description: '目录生成与预览滚动联动',
  },
  {
    id: 'externalLinks',
    label: 'External links',
    tag: 'playground demo',
    description: '外链在新标签页打开',
  },
]

const enabledCount = computed(() => featureDefinitions.filter((item) => features[item.id]).length)

// Plugin instances are created once so toggling keeps any internal caches
// (highlighter, task-list renderer, TOC subscription) intact.
const gfm = gfmPlugin()
const highlight = highlightPlugin()
const math = mathPlugin()
const mermaid = mermaidPlugin()
const upload = uploadPlugin({
  onUpload: createDemoUploadHandler(),
  maxSize: 10 * 1024 * 1024,
})
const toc = createTocPlugin({ levels: [1, 2, 3, 4] })
const externalLinks = externalLinksPlugin()

const plugins = computed<MarkeditPlugin[]>(() => {
  const list: MarkeditPlugin[] = []
  if (features.gfm) list.push(gfm)
  if (features.highlight) list.push(highlight)
  if (features.math) list.push(math)
  if (features.mermaid) list.push(mermaid)
  if (features.upload) list.push(upload)
  if (features.toc) list.push(toc)
  if (features.externalLinks) list.push(externalLinks)
  return list
})

const tocItems = computed(() => toc.items.value)
const activeHeading = computed(() => toc.activeId.value)

const tocOpen = ref(true)
const showToc = computed(() => features.toc && tocOpen.value)
const pluginMenuOpen = ref(false)

function scrollToHeading(id: string): void {
  toc.scrollTo(id)
}

const workerEnabled = ref(params.get('worker') !== '0')
const size = ref(initialLines > 0 ? initialLines : 0)
const sizeOptions = [
  { value: 0, label: 'Sample' },
  { value: 1000, label: '1K' },
  { value: 5000, label: '5K' },
  { value: 10000, label: '10K' },
]

const previewMode = ref('')
const totalBlocks = ref(0)
const renderedBlocks = ref(0)
let previewObserver: MutationObserver | null = null

function selectSize(value: number): void {
  size.value = value
  markdown.value = value > 0 ? generateMarkdown(value) : initialMarkdown
}

const themeOptions: { value: ThemeMode; label: string; icon: string }[] = [
  {
    value: 'light',
    label: 'Light',
    icon: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  },
  {
    value: 'dark',
    label: 'Dark',
    icon: '<path d="M20 14.5a8 8 0 1 1-10.5-10.4 6.5 6.5 0 0 0 10.5 10.4z"/>',
  },
  {
    value: 'auto',
    label: 'Auto',
    icon: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  },
]

const engineLabel = computed(() => (previewMode.value === 'worker' ? 'Worker' : 'Main thread'))

function handleSave(): void {
  saved.value = true
  window.clearTimeout(savedTimer)
  savedTimer = window.setTimeout(() => {
    saved.value = false
  }, 2000)
}

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') pluginMenuOpen.value = false
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
  const preview = document.querySelector<HTMLElement>('.markedit-preview')
  if (!preview) return
  const sync = (): void => {
    previewMode.value = preview.dataset.previewMode ?? ''
    totalBlocks.value = Number(preview.dataset.totalBlocks ?? 0)
    renderedBlocks.value = Number(preview.dataset.renderedBlocks ?? 0)
  }
  sync()
  previewObserver = new MutationObserver(sync)
  previewObserver.observe(preview, {
    attributes: true,
    attributeFilter: ['data-preview-mode', 'data-total-blocks', 'data-rendered-blocks'],
  })
})

watch(
  () => features.toc,
  (enabled) => {
    if (enabled) tocOpen.value = true
  },
)

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
  window.clearTimeout(savedTimer)
  previewObserver?.disconnect()
})
</script>

<template>
  <div class="shell">
    <header class="topbar">
      <div class="topbar-left">
        <div class="brand">
          <span class="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M4 18V6l5 6 5-6v12" />
              <path d="M18 8v10M15 15l3 3 3-3" />
            </svg>
          </span>
          <div class="brand-text">
            <span class="brand-name">markedit</span>
            <span class="brand-sub">Vue 3 · CodeMirror 6 · markdown-it</span>
          </div>
        </div>
      </div>

      <div class="topbar-center">
        <div class="segmented size-switch" role="group" aria-label="Document size">
          <button
            v-for="option in sizeOptions"
            :key="option.value"
            type="button"
            class="segment"
            :class="{ active: size === option.value }"
            :aria-pressed="size === option.value"
            :title="option.value === 0 ? 'Showcase document' : `${option.value.toLocaleString()} line benchmark document`"
            @click="selectSize(option.value)"
          >
            {{ option.label }}
          </button>
        </div>
      </div>

      <div class="topbar-right">
        <button
          type="button"
          class="topbar-button"
          :class="{ active: showToc }"
          :disabled="!features.toc"
          :aria-pressed="showToc"
          :title="features.toc ? 'Toggle outline' : 'Enable the TOC plugin to use the outline'"
          @click="tocOpen = !tocOpen"
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
            <path d="M4 6h16M4 12h10M4 18h13" />
          </svg>
          <span class="button-label">Outline</span>
        </button>

        <div class="plugin-menu">
          <button
            type="button"
            class="topbar-button"
            :class="{ active: pluginMenuOpen }"
            :aria-expanded="pluginMenuOpen"
            aria-haspopup="dialog"
            @click="pluginMenuOpen = !pluginMenuOpen"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M9 3v4M15 3v4M7 7h10a2 2 0 0 1 2 2v3a7 7 0 0 1-14 0V9a2 2 0 0 1 2-2zM12 19v2" />
            </svg>
            <span class="button-label">Plugins</span>
            <span class="badge">{{ enabledCount }}</span>
          </button>

          <div v-if="pluginMenuOpen" class="popover" role="dialog" aria-label="Plugins">
            <div class="popover-header">
              <span>Plugins</span>
              <span class="popover-count">{{ enabledCount }}/{{ featureDefinitions.length }} active</span>
            </div>
            <div class="popover-list">
              <label
                v-for="feature in featureDefinitions"
                :key="feature.id"
                class="feature-row"
                :class="{ active: features[feature.id] }"
              >
                <span class="feature-info">
                  <span class="feature-title">{{ feature.label }}</span>
                  <span class="feature-tag">{{ feature.tag }}</span>
                  <span class="feature-desc">{{ feature.description }}</span>
                </span>
                <input v-model="features[feature.id]" type="checkbox" class="sr-only" />
                <span class="switch" :class="{ on: features[feature.id] }" aria-hidden="true" />
              </label>
            </div>
          </div>
        </div>

        <label class="worker-control" title="Render Markdown in a Web Worker">
          <span class="worker-label">Worker</span>
          <input v-model="workerEnabled" type="checkbox" class="sr-only" />
          <span class="switch" :class="{ on: workerEnabled }" aria-hidden="true" />
        </label>

        <div class="segmented theme-switch" role="group" aria-label="Theme">
          <button
            v-for="option in themeOptions"
            :key="option.value"
            type="button"
            class="segment icon-segment"
            :class="{ active: mode === option.value }"
            :aria-pressed="mode === option.value"
            :aria-label="option.label"
            :title="`${option.label} theme`"
            @click="setMode(option.value)"
          >
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="option.icon" />
          </button>
        </div>
      </div>

      <div v-if="pluginMenuOpen" class="popover-backdrop" @click="pluginMenuOpen = false" />
    </header>

    <main class="workspace" :class="{ 'with-toc': showToc }">
      <TocPanel
        v-if="showToc"
        :items="tocItems"
        :active-id="activeHeading"
        @select="scrollToHeading"
      />

      <section class="editor-panel">
        <MarkdownEditor
          v-model="markdown"
          :plugins="plugins"
          :worker="workerEnabled"
          height="100%"
          @save="handleSave"
        />
      </section>
    </main>

    <footer class="statusbar">
      <span class="stats">
        <span class="stat">{{ store.lineCount }} lines</span>
        <span class="stat">{{ store.wordCount }} words</span>
        <span class="stat">{{ store.charCount }} chars</span>
        <span class="engine-pill" :class="previewMode === 'worker' ? 'worker' : 'local'">
          <span class="dot" aria-hidden="true" />
          {{ engineLabel }} · {{ renderedBlocks }}/{{ totalBlocks }} blocks
        </span>
      </span>
      <span class="hint">Ctrl/⌘ + B · I · K · ` · Shift+X · Shift+C · S</span>
      <span class="saved" :class="{ visible: saved }" role="status">Draft saved</span>
    </footer>
  </div>
</template>

<style scoped>
.shell {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--mk-bg);
  color: var(--mk-fg);
}

.topbar {
  position: relative;
  z-index: 30;
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  height: 58px;
  padding: 0 18px;
  border-bottom: 1px solid var(--mk-border-muted);
  background: var(--mk-surface);
}

.topbar-left,
.topbar-center,
.topbar-right {
  display: flex;
  align-items: center;
  min-width: 0;
}

.topbar-left {
  flex: 1 1 0;
}

.topbar-center {
  flex: 0 0 auto;
  justify-content: center;
}

.topbar-right {
  flex: 1 1 0;
  justify-content: flex-end;
  gap: 8px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.brand-mark {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 9px;
  background: var(--mk-accent);
  color: #ffffff;
  box-shadow: 0 4px 12px color-mix(in srgb, var(--mk-accent) 35%, transparent);
}

.brand-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.25;
}

.brand-name {
  font-size: 15px;
  font-weight: 650;
  letter-spacing: -0.01em;
}

.brand-sub {
  overflow: hidden;
  color: var(--mk-muted);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.segmented {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border: 1px solid var(--mk-border);
  border-radius: 9px;
  background: var(--mk-toolbar-bg);
}

.segment {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 34px;
  height: 26px;
  padding: 0 10px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--mk-muted);
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
}

.segment:hover {
  color: var(--mk-fg);
}

.segment.active {
  background: var(--mk-bg);
  color: var(--mk-fg);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
}

.segment:focus-visible,
.topbar-button:focus-visible {
  outline: 2px solid var(--mk-accent);
  outline-offset: 1px;
}

.icon-segment {
  width: 30px;
  padding: 0;
}

.topbar-button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--mk-muted);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.topbar-button:hover:not(:disabled) {
  background: var(--mk-toolbar-hover);
  color: var(--mk-fg);
}

.topbar-button.active {
  border-color: var(--mk-border);
  background: var(--mk-toolbar-bg);
  color: var(--mk-fg);
}

.topbar-button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--mk-accent) 16%, transparent);
  color: var(--mk-accent);
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.plugin-menu {
  position: relative;
}

.popover {
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  z-index: 50;
  width: 330px;
  padding: 10px;
  border: 1px solid var(--mk-border);
  border-radius: 12px;
  background: var(--mk-surface);
  box-shadow: var(--mk-shadow);
}

.popover-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 8px 10px;
  color: var(--mk-fg);
  font-size: 12px;
  font-weight: 600;
}

.popover-count {
  color: var(--mk-muted);
  font-size: 11px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.popover-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.feature-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px;
  border-radius: 8px;
  cursor: pointer;
  transition: background-color 0.12s ease;
}

.feature-row:hover {
  background: var(--mk-toolbar-hover);
}

.feature-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.feature-title {
  color: var(--mk-fg);
  font-size: 12.5px;
  font-weight: 600;
}

.feature-tag {
  overflow: hidden;
  color: var(--mk-accent);
  font-family: var(--mk-font-mono);
  font-size: 10.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.feature-desc {
  color: var(--mk-muted);
  font-size: 11px;
}

.feature-row:not(.active) .feature-title {
  color: var(--mk-muted);
}

.popover-backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
}

.worker-control {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 32px;
  padding: 0 8px;
  border-radius: 8px;
  color: var(--mk-muted);
  font-size: 12px;
  cursor: pointer;
  user-select: none;
}

.worker-control:hover {
  background: var(--mk-toolbar-hover);
  color: var(--mk-fg);
}

.worker-label {
  font-weight: 500;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.switch {
  position: relative;
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  width: 32px;
  height: 18px;
  padding: 2px;
  border-radius: 999px;
  background: var(--mk-border);
  transition: background-color 0.15s ease;
}

.switch::after {
  content: '';
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
  transition: transform 0.15s ease;
}

.switch.on {
  background: var(--mk-accent);
}

.switch.on::after {
  transform: translateX(14px);
}

.feature-row:has(.sr-only:focus-visible) .switch,
.worker-control:has(.sr-only:focus-visible) .switch {
  outline: 2px solid var(--mk-accent);
  outline-offset: 2px;
}

.workspace {
  position: relative;
  display: flex;
  flex: 1 1 auto;
  gap: 14px;
  min-height: 0;
  padding: 14px 18px;
}

.workspace.with-toc {
  padding-left: 264px;
}

.editor-panel {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

.editor-panel > :deep(.markedit) {
  flex: 1 1 auto;
  min-height: 0;
}

.statusbar {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 8px 18px;
  border-top: 1px solid var(--mk-border-muted);
  color: var(--mk-muted);
  font-size: 12px;
  white-space: nowrap;
}

.stats {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  font-variant-numeric: tabular-nums;
}

.stat {
  display: inline-flex;
  align-items: center;
}

.stat + .stat::before {
  content: '·';
  margin-right: 12px;
  color: var(--mk-border);
}

.engine-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 9px;
  border: 1px solid var(--mk-border-muted);
  border-radius: 999px;
  background: var(--mk-toolbar-bg);
  color: var(--mk-muted);
  font-size: 11px;
}

.engine-pill .dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #d29922;
}

.engine-pill.worker .dot {
  background: #1a7f37;
}

.hint {
  overflow: hidden;
  text-overflow: ellipsis;
}

.saved {
  min-width: 72px;
  text-align: right;
  opacity: 0;
  transition: opacity 0.2s ease;
}

.saved.visible {
  opacity: 1;
  color: var(--mk-accent);
}

@media (max-width: 1080px) {
  .button-label,
  .brand-sub {
    display: none;
  }
}

@media (max-width: 860px) {
  .topbar {
    gap: 8px;
    padding: 0 10px;
  }

  .worker-label {
    display: none;
  }

  .workspace {
    padding: 10px;
  }

  .workspace.with-toc {
    padding-left: 10px;
  }

  .hint {
    display: none;
  }
}

@media (max-width: 620px) {
  .topbar-center {
    display: none;
  }

  .topbar-right {
    gap: 4px;
  }

  .stats .stat:nth-child(n + 2) {
    display: none;
  }
}
</style>
