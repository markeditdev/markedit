import type { Extension } from '@codemirror/state'
import type { MarkdownIt, Token } from 'markdown-it'

export type ThemeMode = 'light' | 'dark' | 'auto'
export type ResolvedTheme = 'light' | 'dark'

/**
 * One parsed top-level Markdown block. Blocks are the unit of incremental
 * parsing, virtual scrolling and lazy DOM hydration.
 */
export interface PreviewBlock {
  /** Stable identity assigned by the block parser; used for DOM keys and height caching. */
  id: number
  /** First source line (0-based, inclusive). */
  startLine: number
  /** Last source line (0-based, exclusive). */
  endLine: number
  /** Rendered HTML fragment for this block (without heavy code highlighting). */
  html: string
  /** Approximate visible text length; used only for height estimation. */
  textLength: number
  /** Raw Markdown source of this block. Passed to plugin transforms and DOM hooks. */
  source: string
}

/** A single text replacement expressed as offsets in the document before the edit. */
export interface DocumentEdit {
  from: number
  to: number
  insert: string
}

/** Result of incrementally re-parsing a region after an edit. */
export interface BlockPatch {
  /** Index of the first replaced block in the previous block array. */
  start: number
  /** Number of blocks removed starting at `start`. */
  deleteCount: number
  /** Newly parsed blocks (with absolute line numbers). */
  blocks: PreviewBlock[]
  /** Change in total document line count; blocks after the patch shift by this. */
  lineDelta: number
  /** Document version this patch brings the consumer to. */
  version: number
  /** Total document line count after the edit. */
  totalLines: number
}

/**
 * Incremental edit stream shared between the editor and the preview.
 * `getSnapshot()` and emitted edits are always consistent with each other.
 */
export interface EditChannel {
  getSnapshot(): { doc: string; version: number }
  subscribe(listener: (edit: DocumentEdit, version: number) => void): () => void
}

export interface ScrollMetrics {
  scrollTop: number
  scrollHeight: number
  clientHeight: number
}

export interface PreviewContext {
  /** Scroll container element of the preview, or `null` before mount. */
  readonly previewRoot: HTMLElement | null
  /** Current block list (read-only snapshot). */
  getBlocks(): readonly PreviewBlock[]
  /** Scroll the preview container so the given 0-based source line is near the top. */
  scrollToLine(line: number): void
  /** Top offset (px) of the block containing the given source line. */
  getLineTop(line: number): number
  /** Subscribe to preview scroll metrics. Returns an unsubscribe function. */
  onPreviewScroll(listener: (metrics: ScrollMetrics) => void): () => void
}

export interface BlockMountContext extends PreviewContext {
  /** Renderer theme resolved at mount time. */
  theme: ResolvedTheme
  /**
   * Run `callback` once the block actually intersects the preview viewport.
   * Use this for expensive lazy work (syntax highlighting, diagrams) so blocks
   * outside the viewport are never processed ahead of time.
   */
  whenVisible: (callback: () => void | Promise<void>) => () => void
}

/**
 * A markedit plugin bundles editor/preview integrations into one object.
 * Features such as GFM, highlighting, math, mermaid, upload and TOC are each
 * shipped as an independent plugin implementing this contract.
 */
export interface MarkeditPlugin {
  /** Unique identifier, e.g. `@markedits/plugin-gfm`. */
  name: string
  /**
   * Configure the markdown-it instance in the local (main-thread) block parser.
   * Plugins using this hook disable the Web Worker path for the preview.
   */
  setupMarkdownIt?: (md: MarkdownIt) => void
  /**
   * Synchronous HTML transform applied per block on the main thread after the
   * parse engine (worker or local) produced the block HTML. Works in both
   * engine modes. `markdown` is the block's raw source.
   */
  transformHtml?: (html: string, markdown: string, block?: PreviewBlock) => string
  /**
   * Called whenever the block list changes (initial render and incremental
   * patches). Useful for generating derived data such as a table of contents.
   */
  onBlocksChange?: (blocks: readonly PreviewBlock[], context: PreviewContext) => void
  /**
   * Called on the main thread when a block is mounted into the virtualized
   * preview. Only blocks near the viewport are mounted. Return an optional
   * cleanup function. Use `context.whenVisible` to defer heavy work until the
   * block is actually visible.
   */
  onBlockMount?: (
    el: HTMLElement,
    block: PreviewBlock,
    context: BlockMountContext,
  ) => void | (() => void)
  /** Extra CodeMirror 6 extensions contributed to the editor. */
  editorExtensions?: () => Extension | Extension[]
  /** Release resources when the owning preview is disposed. */
  dispose?: () => void
}

export interface RenderResult {
  html: string
  tokens: Token[]
}

export type { Token }
