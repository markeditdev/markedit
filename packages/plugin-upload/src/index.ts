import { StateEffect, StateField, type Extension } from '@codemirror/state'
import { Decoration, EditorView, WidgetType } from '@codemirror/view'
import type { MarkeditPlugin } from '@markedits/markedit'

export interface UploadContext {
  /** Report upload progress from 0 to 100. */
  onProgress: (percent: number) => void
  /** Aborted when the owning plugin/editor is disposed. */
  signal: AbortSignal
}

export type UploadResult =
  | string
  | {
      url: string
      alt?: string
      title?: string
      /** Full Markdown snippet; overrides automatic image/link generation. */
      markdown?: string
    }

export type UploadHandler = (
  file: File,
  context: UploadContext,
) => UploadResult | Promise<UploadResult>

export interface UploadPluginOptions {
  onUpload: UploadHandler
  /** Filter which files are accepted (default: all). */
  accept?: (file: File) => boolean
  /** Maximum file size in bytes (default: 25 MB). */
  maxSize?: number
  /** Insert mode; `auto` uses image syntax for `image/*` and links otherwise. */
  insert?: 'auto' | 'image' | 'link' | ((file: File, result: UploadResult) => string)
  /** Show the inline progress chip inside the editor (default `true`). */
  showProgress?: boolean
  onError?: (error: unknown, file: File) => void
  onComplete?: (file: File, result: UploadResult) => void
}

const DEFAULT_MAX_SIZE = 25 * 1024 * 1024

function normalizeResult(result: UploadResult): { url: string; alt?: string; title?: string; markdown?: string } {
  return typeof result === 'string' ? { url: result } : result
}

/** Escapes a Markdown link/image label. */
export function escapeMarkdownLabel(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\[/g, '\\[').replace(/\]/g, '\\]').replace(/\r?\n/g, ' ')
}

function formatUrl(url: string): string {
  return /[\s()]/.test(url) ? `<${url.replace(/>/g, '%3E')}>` : url
}

/** Builds the Markdown snippet inserted after a successful upload. */
export function buildUploadMarkdown(
  file: File,
  result: UploadResult,
  mode: UploadPluginOptions['insert'] = 'auto',
): string {
  const normalized = normalizeResult(result)
  if (normalized.markdown) return normalized.markdown
  if (typeof mode === 'function') return mode(file, result)

  const label = escapeMarkdownLabel(normalized.alt ?? file.name)
  const url = formatUrl(normalized.url)
  const resolvedMode =
    mode === 'auto' ? (file.type.startsWith('image/') ? 'image' : 'link') : mode

  if (resolvedMode === 'image') {
    return `![${label}](${url})`
  }
  const title = normalized.title ? ` "${normalized.title.replace(/"/g, '\\"')}"` : ''
  return `[${label}](${url}${title})`
}

/** Extracts files from a drop/paste `DataTransfer`. */
export function extractFilesFromTransfer(transfer: DataTransfer | null): File[] {
  if (!transfer) return []
  const files: File[] = []
  if (transfer.files && transfer.files.length > 0) {
    for (let i = 0; i < transfer.files.length; i += 1) {
      const file = transfer.files.item(i)
      if (file) files.push(file)
    }
    return files
  }
  if (transfer.items) {
    for (let i = 0; i < transfer.items.length; i += 1) {
      const item = transfer.items[i]
      if (item?.kind === 'file') {
        const file = item.getAsFile()
        if (file) files.push(file)
      }
    }
  }
  return files
}

export interface XhrUploaderOptions {
  /** Upload endpoint, or a function deriving one per file. */
  url: string | ((file: File) => string)
  method?: 'POST' | 'PUT'
  /** Multipart field name (default `'file'`). */
  fieldName?: string
  /** Extra request headers, e.g. `Authorization` or custom CORS headers. */
  headers?: Record<string, string> | ((file: File) => Record<string, string>)
  /** Send cookies / HTTP auth across origins (server must allow credentials). */
  withCredentials?: boolean
  /** Request timeout in milliseconds. */
  timeout?: number
  /** Custom response parser; default reads JSON `{ url, alt, title }`. */
  parseResponse?: (xhr: XMLHttpRequest, file: File) => UploadResult
  /** Injectable XMLHttpRequest factory for tests. */
  xhrFactory?: () => XMLHttpRequest
}

function defaultParseResponse(xhr: XMLHttpRequest, file: File): UploadResult {
  const text = xhr.responseText ?? ''
  if (!text) throw new Error('Upload response was empty')
  try {
    const data = JSON.parse(text) as unknown
    if (typeof data === 'string') return { url: data, alt: file.name }
    if (data && typeof data === 'object' && typeof (data as { url?: unknown }).url === 'string') {
      const record = data as { url: string; alt?: string; title?: string; markdown?: string }
      return record
    }
    throw new Error('Upload response JSON is missing a string "url" field')
  } catch (error) {
    if (error instanceof SyntaxError) {
      const trimmed = text.trim()
      if (/^(https?:|data:|\/)/.test(trimmed)) return { url: trimmed, alt: file.name }
      throw new Error('Upload response was not valid JSON or a URL')
    }
    throw error
  }
}

/**
 * Creates an XHR-based upload handler with upload progress events and abort
 * support. Works with any CORS-enabled endpoint: make sure the server allows
 * your origin (`Access-Control-Allow-Origin`) and any custom headers in
 * `Access-Control-Allow-Headers`; set `withCredentials` when cookies are used.
 */
export function createXhrUploader(options: XhrUploaderOptions): UploadHandler {
  return (file, context) =>
    new Promise<UploadResult>((resolve, reject) => {
      const xhr = (options.xhrFactory ?? (() => new XMLHttpRequest()))()
      const url = typeof options.url === 'function' ? options.url(file) : options.url
      let settled = false
      const cleanup = (): void => {
        context.signal.removeEventListener('abort', onAbort)
      }
      const succeed = (value: UploadResult): void => {
        if (settled) return
        settled = true
        cleanup()
        resolve(value)
      }
      const fail = (error: Error): void => {
        if (settled) return
        settled = true
        cleanup()
        reject(error)
      }
      const onAbort = (): void => {
        xhr.abort()
        fail(new Error('Upload aborted'))
      }

      try {
        xhr.open(options.method ?? 'POST', url, true)
        xhr.withCredentials = options.withCredentials ?? false
        if (options.timeout) xhr.timeout = options.timeout
        const headers =
          typeof options.headers === 'function' ? options.headers(file) : options.headers
        for (const [name, value] of Object.entries(headers ?? {})) {
          xhr.setRequestHeader(name, value)
        }
        if (xhr.upload) {
          xhr.upload.onprogress = (event: ProgressEvent) => {
            if (event.lengthComputable && event.total > 0) {
              context.onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)))
            }
          }
        }
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              const result = options.parseResponse
                ? options.parseResponse(xhr, file)
                : defaultParseResponse(xhr, file)
              succeed(result)
            } catch (error) {
              fail(error instanceof Error ? error : new Error(String(error)))
            }
          } else {
            fail(new Error(`Upload failed with HTTP ${xhr.status}`))
          }
        }
        xhr.onerror = () => fail(new Error('Upload failed: network error or blocked by CORS'))
        xhr.ontimeout = () => fail(new Error('Upload timed out'))
        xhr.onabort = () => fail(new Error('Upload aborted'))
        if (context.signal.aborted) {
          fail(new Error('Upload aborted'))
          return
        }
        context.signal.addEventListener('abort', onAbort, { once: true })

        const form = new FormData()
        form.append(options.fieldName ?? 'file', file)
        context.onProgress(0)
        xhr.send(form)
      } catch (error) {
        fail(error instanceof Error ? error : new Error(String(error)))
      }
    })
}

interface UploadEntry {
  id: number
  name: string
  percent: number
  pos: number
  status: 'uploading' | 'error'
}

type UploadAction =
  | { type: 'add'; entry: UploadEntry }
  | { type: 'progress'; id: number; percent: number }
  | { type: 'remove'; id: number }

const uploadEffect = StateEffect.define<UploadAction>()

class UploadWidget extends WidgetType {
  constructor(readonly entry: UploadEntry) {
    super()
  }

  eq(other: UploadWidget): boolean {
    return (
      other.entry.id === this.entry.id &&
      other.entry.percent === this.entry.percent &&
      other.entry.status === this.entry.status &&
      other.entry.name === this.entry.name
    )
  }

  toDOM(): HTMLElement {
    const wrap = document.createElement('span')
    wrap.className = `markedit-upload markedit-upload-${this.entry.status}`
    wrap.setAttribute('role', 'status')
    wrap.setAttribute('aria-label', `Uploading ${this.entry.name}: ${this.entry.percent}%`)
    const name = document.createElement('span')
    name.className = 'markedit-upload-name'
    name.textContent = this.entry.name
    const bar = document.createElement('span')
    bar.className = 'markedit-upload-bar'
    const fill = document.createElement('span')
    fill.className = 'markedit-upload-fill'
    fill.style.width = `${this.entry.percent}%`
    bar.appendChild(fill)
    const pct = document.createElement('span')
    pct.className = 'markedit-upload-percent'
    pct.textContent = `${this.entry.percent}%`
    wrap.append(name, bar, pct)
    return wrap
  }

  ignoreEvent(): boolean {
    return true
  }
}

const uploadEntriesField = StateField.define<UploadEntry[]>({
  create: () => [],
  update(entries, transaction) {
    let next = entries
    if (transaction.docChanged) {
      next = next.map((entry) => ({
        ...entry,
        pos: transaction.changes.mapPos(entry.pos, 1),
      }))
    }
    for (const effect of transaction.effects) {
      if (!effect.is(uploadEffect)) continue
      const action = effect.value
      if (action.type === 'add') {
        next = [...next, action.entry]
      } else if (action.type === 'progress') {
        next = next.map((entry) =>
          entry.id === action.id ? { ...entry, percent: action.percent } : entry,
        )
      } else {
        next = next.filter((entry) => entry.id !== action.id)
      }
    }
    return next
  },
  provide: (field) =>
    EditorView.decorations.compute([field], (state) => {
      const entries = state.field(field)
      if (entries.length === 0) return Decoration.none
      const docLength = state.doc.length
      const ranges = entries.map((entry) =>
        Decoration.widget({
          widget: new UploadWidget(entry),
          side: 1,
        }).range(Math.max(0, Math.min(entry.pos, docLength))),
      )
      return Decoration.set(ranges, true)
    }),
})

let styleInjected = false
const STYLE_ID = 'markedit-upload-styles'

function injectUploadStyles(): void {
  if (styleInjected || typeof document === 'undefined') return
  if (document.getElementById(STYLE_ID)) {
    styleInjected = true
    return
  }
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = `
.markedit-upload { display: inline-flex; align-items: center; gap: 6px; margin: 0 2px; padding: 1px 6px; border: 1px solid var(--mk-border, #d1d9e0); border-radius: 999px; background: var(--mk-toolbar-bg, #f6f8fa); color: var(--mk-muted, #59636e); font-family: var(--mk-font-sans, sans-serif); font-size: 11px; line-height: 1.5; vertical-align: middle; }
.markedit-upload-name { max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--mk-fg, #1f2328); }
.markedit-upload-bar { position: relative; width: 48px; height: 4px; border-radius: 999px; background: var(--mk-border, #d1d9e0); overflow: hidden; }
.markedit-upload-fill { position: absolute; inset: 0 auto 0 0; border-radius: inherit; background: var(--mk-accent, #0969da); transition: width 0.15s ease; }
.markedit-upload-percent { min-width: 28px; text-align: right; font-variant-numeric: tabular-nums; }
.markedit-upload-error { border-color: #d1242f; color: #d1242f; }
`
  document.head.appendChild(style)
  styleInjected = true
}

/**
 * Upload plugin: handles files dropped onto or pasted into the editor,
 * displays upload progress inline as a CodeMirror widget and inserts the
 * resulting Markdown after the upload completes.
 *
 * Combine with {@link createXhrUploader} for a CORS-ready XHR uploader with
 * progress reporting.
 */
export function uploadPlugin(options: UploadPluginOptions): MarkeditPlugin {
  let nextId = 1
  const maxSize = options.maxSize ?? DEFAULT_MAX_SIZE

  function accepts(file: File): boolean {
    if (file.size > maxSize) return false
    return options.accept ? options.accept(file) : true
  }

  function queueFiles(view: EditorView, files: File[]): void {
    const accepted = files.filter(accepts)
    if (accepted.length === 0) return
    injectUploadStyles()

    void (async () => {
      for (const file of accepted) {
        const id = nextId++
        const controller = new AbortController()
        const startPos = view.state.selection.main.from
        if (options.showProgress !== false) {
          view.dispatch({
            effects: uploadEffect.of({
              type: 'add',
              entry: {
                id,
                name: file.name,
                percent: 0,
                pos: startPos,
                status: 'uploading',
              },
            }),
          })
        }
        try {
          const result = await options.onUpload(file, {
            signal: controller.signal,
            onProgress(percent) {
              if (options.showProgress === false) return
              const clamped = Math.max(0, Math.min(100, Math.round(percent)))
              view.dispatch({
                effects: uploadEffect.of({ type: 'progress', id, percent: clamped }),
              })
            },
          })
          const snippet = buildUploadMarkdown(file, result, options.insert)
          const selection = view.state.selection.main
          view.dispatch({
            changes: { from: selection.from, to: selection.to, insert: snippet },
            selection: { anchor: selection.from + snippet.length },
            scrollIntoView: true,
            effects: uploadEffect.of({ type: 'remove', id }),
          })
          options.onComplete?.(file, result)
        } catch (error) {
          view.dispatch({ effects: uploadEffect.of({ type: 'remove', id }) })
          if (options.onError) options.onError(error, file)
          else console.error('[markedit] upload failed', error)
        }
      }
    })()
  }

  const handlers = EditorView.domEventHandlers({
    dragover(event) {
      if (!event.dataTransfer) return false
      const hasFiles = Array.from(event.dataTransfer.types ?? []).includes('Files')
      if (!hasFiles) return false
      event.preventDefault()
      event.dataTransfer.dropEffect = 'copy'
      return true
    },
    drop(event, view) {
      const files = extractFilesFromTransfer(event.dataTransfer)
      if (files.length === 0) return false
      event.preventDefault()
      queueFiles(view, files)
      return true
    },
    paste(event, view) {
      const files = extractFilesFromTransfer(event.clipboardData)
      if (files.length === 0) return false
      event.preventDefault()
      queueFiles(view, files)
      return true
    },
  })

  const extensions: Extension[] = [uploadEntriesField, handlers]

  return {
    name: '@markedits/plugin-upload',
    editorExtensions: () => extensions,
    dispose() {
      // Widgets live inside CodeMirror and are cleaned up with the view.
    },
  }
}

export const createUploadPlugin = uploadPlugin
