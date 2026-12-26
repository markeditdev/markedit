import {
  getCurrentScope,
  onScopeDispose,
  ref,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
  type Ref,
  type ShallowRef,
} from 'vue'
import { createPreviewEngine, type PreviewEngine, type PreviewEngineMode } from '../core/previewEngine'
import type { BlockPatch, DocumentEdit, EditChannel, MarkeditPlugin, PreviewBlock } from '../types'

export interface UsePreviewOptions {
  /** Reactive full Markdown source (standalone preview mode). */
  source?: MaybeRefOrGetter<string>
  /** Incremental edit stream from the editor; avoids re-sending the document. */
  editSource?: EditChannel
  /** Reactive list of plugins. Changing the array identity reconnects the engine. */
  plugins?: MaybeRefOrGetter<MarkeditPlugin[]>
  /** Use a Web Worker for parsing/rendering. `false` forces the local fallback. */
  worker?: MaybeRefOrGetter<boolean | undefined>
  onError?: (error: unknown) => void
}

export interface UsePreviewReturn {
  /** Parsed top-level blocks, updated incrementally after every edit. */
  blocks: ShallowRef<PreviewBlock[]>
  /** Document version of the current block list. */
  version: Ref<number>
  /** Whether parsing/rendering currently runs in a Web Worker or on the main thread. */
  mode: Ref<PreviewEngineMode>
  isRendering: Ref<boolean>
  error: Ref<unknown>
  /** Force a full re-parse from the latest known source (used after resync requests). */
  resync: () => void
  dispose: () => void
}

/**
 * Drives the block-level preview pipeline: full parse on init, incremental
 * block patches on edits, executed in a Web Worker when available. The
 * returned blocks feed the virtualized preview; DOM work stays on the main
 * thread.
 */
export function usePreview(options: UsePreviewOptions = {}): UsePreviewReturn {
  const blocks = shallowRef<PreviewBlock[]>([])
  const version = ref(0)
  const mode = ref<PreviewEngineMode>('local')
  const isRendering = ref(false)
  const error = ref<unknown>(null)

  let engine: PreviewEngine | null = null
  let unsubscribe: (() => void) | null = null
  let disposed = false

  // Edit-channel bookkeeping. `editChannelVersion` tracks the last version we
  // have forwarded to the engine.
  let editChannelVersion = 0

  // Standalone source bookkeeping.
  let sourceDoc = ''
  let sourceVersion = 0

  function getTransformers(): ((html: string, markdown: string, block?: PreviewBlock) => string)[] {
    const plugins = toValue(options.plugins) ?? []
    return plugins
      .filter((plugin) => typeof plugin.transformHtml === 'function')
      .map((plugin) => plugin.transformHtml!.bind(plugin))
  }

  function transformBlocks(list: PreviewBlock[]): PreviewBlock[] {
    const transformers = getTransformers()
    if (transformers.length === 0) return list
    let changed = false
    const next = list.map((block) => {
      let html = block.html
      for (const transform of transformers) {
        try {
          html = transform(html, block.source, block)
        } catch (err) {
          options.onError?.(err)
        }
      }
      if (html === block.html) return block
      changed = true
      return {
        ...block,
        html,
        textLength: html.replace(/<[^>]*>/g, '').length,
      }
    })
    return changed ? next : list
  }

  function applyPatch(patch: BlockPatch): void {
    const current = blocks.value.slice()
    const nextBlocks = transformBlocks(patch.blocks)
    current.splice(patch.start, patch.deleteCount, ...nextBlocks)
    if (patch.lineDelta !== 0) {
      const shiftFrom = patch.start + nextBlocks.length
      for (let i = shiftFrom; i < current.length; i += 1) {
        const block = current[i]!
        block.startLine += patch.lineDelta
        block.endLine += patch.lineDelta
      }
    }
    blocks.value = current
    version.value = patch.version
    error.value = null
  }

  function requestResync(): void {
    if (!engine || disposed) return
    if (options.editSource) {
      const snapshot = options.editSource.getSnapshot()
      editChannelVersion = snapshot.version
      isRendering.value = true
      engine.init(snapshot.doc, snapshot.version)
      return
    }
    if (options.source !== undefined) {
      sourceDoc = toValue(options.source) ?? ''
      sourceVersion += 1
      isRendering.value = true
      engine.init(sourceDoc, sourceVersion)
    }
  }

  function teardown(): void {
    unsubscribe?.()
    unsubscribe = null
    engine?.dispose()
    engine = null
  }

  function connect(): void {
    teardown()
    if (disposed) return

    error.value = null
    editChannelVersion = 0

    const nextEngine = createPreviewEngine({
      plugins: toValue(options.plugins) ?? [],
      preferWorker: toValue(options.worker),
      onInit(nextBlocks, initVersion) {
        if (engine !== nextEngine) return
        blocks.value = transformBlocks(nextBlocks)
        version.value = initVersion
        error.value = null
        isRendering.value = false
      },
      onPatch(patch) {
        if (engine !== nextEngine) return
        applyPatch(patch)
      },
      onResync() {
        if (engine !== nextEngine) return
        requestResync()
      },
      onError(err) {
        if (engine !== nextEngine) return
        error.value = err
        isRendering.value = false
        options.onError?.(err)
      },
    })
    engine = nextEngine
    mode.value = nextEngine.mode
    isRendering.value = true

    if (options.editSource) {
      const channel = options.editSource
      const pending: { edit: DocumentEdit; version: number }[] = []
      let ready = false

      unsubscribe = channel.subscribe((edit, editVersion) => {
        if (engine !== nextEngine) return
        if (!ready) {
          pending.push({ edit, version: editVersion })
          return
        }
        if (editVersion <= editChannelVersion) return
        if (editVersion !== editChannelVersion + 1) {
          requestResync()
          return
        }
        editChannelVersion = editVersion
        nextEngine.applyEdit(edit, editVersion)
      })

      const snapshot = channel.getSnapshot()
      editChannelVersion = snapshot.version
      ready = true
      nextEngine.init(snapshot.doc, snapshot.version)

      // Replay edits received between subscribing and taking the snapshot.
      for (const item of pending) {
        if (item.version <= editChannelVersion) continue
        if (item.version !== editChannelVersion + 1) {
          requestResync()
          break
        }
        editChannelVersion = item.version
        nextEngine.applyEdit(item.edit, item.version)
      }
      return
    }

    if (options.source !== undefined) {
      sourceDoc = toValue(options.source) ?? ''
      sourceVersion += 1
      nextEngine.init(sourceDoc, sourceVersion)
    }
  }

  connect()

  if (options.editSource === undefined && options.source !== undefined) {
    watch(
      () => toValue(options.source) ?? '',
      (value) => {
        if (!engine || disposed) return
        if (value === sourceDoc) return
        sourceDoc = value
        sourceVersion += 1
        isRendering.value = true
        engine.init(value, sourceVersion)
      },
    )
  }

  watch(
    [() => toValue(options.plugins), () => toValue(options.worker)],
    ([plugins, worker], [prevPlugins, prevWorker]) => {
      if (plugins === prevPlugins && worker === prevWorker) return
      if (options.editSource !== undefined || options.source !== undefined) connect()
    },
  )

  function resync(): void {
    requestResync()
  }

  function dispose(): void {
    disposed = true
    teardown()
    blocks.value = []
  }

  if (getCurrentScope()) {
    onScopeDispose(dispose)
  }

  return { blocks, version, mode, isRendering, error, resync, dispose }
}
