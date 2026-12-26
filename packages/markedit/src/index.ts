import './styles/index.css'

export { default as MarkdownEditor } from './components/MarkdownEditor.vue'
export { default as MdPreview } from './components/MdPreview.vue'
export { default as MarkdownToolbar } from './components/MarkdownToolbar.vue'

export { useEditor } from './composables/useEditor'
export { usePreview } from './composables/usePreview'
export { useVirtualBlocks, estimateBlockHeight } from './composables/useVirtualBlocks'
export { useToolbar, detectActiveActions } from './composables/useToolbar'
export { useShortcuts, defaultShortcuts } from './composables/useShortcuts'
export { useTheme } from './composables/useTheme'
export { useScrollSync } from './composables/useScrollSync'

export { useMarkeditStore } from './stores/editor'
export { createMarkdownRenderer } from './core/renderer'
export {
  MarkdownBlockParser,
  createMarkdownBlockParser,
  buildLineStarts,
  lineIndexAtOffset,
} from './core/blockParser'
export { createPreviewEngine } from './core/previewEngine'
export { observeVisibility } from './core/visibility'
export { EditChannelKey, PreviewRootKey } from './core/keys'

export type { UseEditorOptions, UseEditorReturn } from './composables/useEditor'
export type { UsePreviewOptions, UsePreviewReturn } from './composables/usePreview'
export type {
  ScrollMetrics,
  UseVirtualBlocksOptions,
  UseVirtualBlocksReturn,
  VirtualBlockItem,
} from './composables/useVirtualBlocks'
export type {
  UseToolbarReturn,
  ToolbarAction,
  ToolbarActionId,
  ToolbarGroup,
} from './composables/useToolbar'
export type {
  ShortcutDefinition,
  UseShortcutsOptions,
  UseShortcutsReturn,
} from './composables/useShortcuts'
export type { UseThemeOptions, UseThemeReturn } from './composables/useTheme'
export type { UseScrollSyncOptions, UseScrollSyncReturn } from './composables/useScrollSync'
export type { MarkdownRenderer, MarkdownRendererOptions, RenderEnv } from './core/renderer'
export type {
  MarkdownBlockParserOptions,
} from './core/blockParser'
export type {
  PreviewEngine,
  PreviewEngineMode,
  PreviewEngineOptions,
} from './core/previewEngine'
export type {
  InitRequest,
  EditRequest,
  WorkerRequest,
  InitResponse,
  PatchResponse,
  ResyncResponse,
  ErrorResponse,
  WorkerResponse,
} from './worker/protocol'
export type {
  ResolvedTheme,
  ThemeMode,
  RenderResult,
  MarkeditPlugin,
  PreviewBlock,
  PreviewContext,
  DocumentEdit,
  BlockPatch,
  EditChannel,
  BlockMountContext,
} from './types'
