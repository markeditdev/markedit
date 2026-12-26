import RenderWorker from '../worker/renderWorker?worker&inline'
import type { WorkerRequest, WorkerResponse } from '../worker/protocol'
import type { BlockPatch, DocumentEdit, MarkeditPlugin, PreviewBlock } from '../types'
import { MarkdownBlockParser } from './blockParser'

export type PreviewEngineMode = 'worker' | 'local'

export interface PreviewEngineOptions {
  plugins?: MarkeditPlugin[]
  /** `false` forces the main-thread fallback; `true`/`undefined` use the worker when available. */
  preferWorker?: boolean
  onInit(blocks: PreviewBlock[], version: number): void
  onPatch(patch: BlockPatch): void
  onResync(): void
  onError(error: unknown): void
}

export interface PreviewEngine {
  readonly mode: PreviewEngineMode
  init(doc: string, version: number): void
  applyEdit(edit: DocumentEdit, version: number): void
  dispose(): void
}

function hasMainThreadRenderHooks(plugins: MarkeditPlugin[]): boolean {
  // `transformHtml` runs on the main thread after the engine, so only plugins
  // that need to configure markdown-it itself require the local engine.
  return plugins.some((plugin) => typeof plugin.setupMarkdownIt === 'function')
}

function createWorkerEngine(options: PreviewEngineOptions): PreviewEngine {
  const worker = new RenderWorker()

  worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
    const message = event.data
    switch (message.type) {
      case 'init-result':
        options.onInit(message.blocks, message.version)
        break
      case 'patch':
        options.onPatch(message.patch)
        break
      case 'resync':
        options.onResync()
        break
      case 'error':
        options.onError(new Error(message.message))
        break
    }
  }

  worker.onerror = (event) => {
    options.onError(new Error(event.message || 'Preview worker failed'))
  }

  const post = (message: WorkerRequest): void => {
    worker.postMessage(message)
  }

  return {
    mode: 'worker',
    init(doc, version) {
      post({ type: 'init', doc, version })
    },
    applyEdit(edit, version) {
      post({ type: 'edit', edit, version })
    },
    dispose() {
      worker.onmessage = null
      worker.onerror = null
      worker.terminate()
    },
  }
}

function createLocalEngine(options: PreviewEngineOptions): PreviewEngine {
  const parser = new MarkdownBlockParser({ plugins: options.plugins })

  return {
    mode: 'local',
    init(doc, version) {
      try {
        const blocks = parser.setSource(doc, version)
        options.onInit(blocks, version)
      } catch (error) {
        options.onError(error)
      }
    },
    applyEdit(edit, version) {
      try {
        const patch = parser.applyEdit(edit, version)
        if (patch) options.onPatch(patch)
        else options.onResync()
      } catch (error) {
        options.onError(error)
      }
    },
    dispose() {
      parser.dispose()
    },
  }
}

/**
 * Creates the preview rendering engine: a Web Worker (default in browsers)
 * or, when workers are unavailable or a plugin needs main-thread markdown-it
 * hooks, a main-thread incremental parser.
 */
export function createPreviewEngine(options: PreviewEngineOptions): PreviewEngine {
  const plugins = options.plugins ?? []
  const canUseWorker =
    options.preferWorker !== false &&
    typeof Worker !== 'undefined' &&
    !hasMainThreadRenderHooks(plugins)

  if (canUseWorker) {
    try {
      return createWorkerEngine(options)
    } catch {
      // Worker construction can fail under strict CSP; fall back to local mode.
    }
  }
  return createLocalEngine(options)
}
