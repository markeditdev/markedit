import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MarkdownIt } from 'markdown-it'

const workerMock = vi.hoisted(() => {
  class FakeWorker {
    static instances: FakeWorker[] = []
    static shouldThrow = false
    onmessage: ((event: MessageEvent) => void) | null = null
    onerror: ((event: ErrorEvent) => void) | null = null
    posted: unknown[] = []
    terminated = false

    constructor() {
      if (FakeWorker.shouldThrow) throw new Error('worker unavailable')
      FakeWorker.instances.push(this)
    }

    postMessage(message: unknown): void {
      this.posted.push(message)
    }

    terminate(): void {
      this.terminated = true
    }
  }
  return { FakeWorker }
})

vi.mock('../src/worker/renderWorker?worker&inline', () => ({
  default: workerMock.FakeWorker,
}))

import { createPreviewEngine, type PreviewEngineOptions } from '../src/core/previewEngine'
import { EditChannelKey, PreviewRootKey } from '../src/core/keys'
import type { BlockPatch, MarkeditPlugin, PreviewBlock } from '../src/types'

function makeBlock(id: number, startLine: number, html: string): PreviewBlock {
  return { id, startLine, endLine: startLine + 1, html, textLength: html.length, source: html }
}

function makeOptions(overrides: Partial<PreviewEngineOptions> = {}) {
  return {
    onInit: vi.fn(),
    onPatch: vi.fn(),
    onResync: vi.fn(),
    onError: vi.fn(),
    ...overrides,
  }
}

beforeEach(() => {
  workerMock.FakeWorker.instances.length = 0
  workerMock.FakeWorker.shouldThrow = false
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('preview engine', () => {
  it('runs the local parser engine when workers are disabled', () => {
    const options = makeOptions()
    const engine = createPreviewEngine({ ...options, preferWorker: false })
    expect(engine.mode).toBe('local')

    engine.init('# Title\n\nBody', 1)
    expect(options.onInit).toHaveBeenCalledTimes(1)
    const [blocks, version] = options.onInit.mock.calls[0] as [PreviewBlock[], number]
    expect(version).toBe(1)
    expect(blocks).toHaveLength(2)
    expect(blocks[0]?.html).toContain('<h1>')

    engine.applyEdit({ from: 9, to: 13, insert: 'Text' }, 2)
    expect(options.onPatch).toHaveBeenCalledTimes(1)
    const patch = options.onPatch.mock.calls[0]![0] as BlockPatch
    expect(patch.version).toBe(2)
    expect(patch.blocks.some((block) => block.html.includes('Text'))).toBe(true)

    // A version gap asks the caller to resynchronize.
    engine.applyEdit({ from: 0, to: 0, insert: 'x' }, 9)
    expect(options.onResync).toHaveBeenCalledTimes(1)
    expect(options.onError).not.toHaveBeenCalled()

    engine.dispose()
  })

  it('falls back to local mode when plugins need main-thread markdown-it hooks', () => {
    vi.stubGlobal('Worker', class {})
    const plugins: MarkeditPlugin[] = [{ name: 'hook', setupMarkdownIt: () => {} }]
    const engine = createPreviewEngine({ ...makeOptions(), plugins })
    expect(engine.mode).toBe('local')
    expect(workerMock.FakeWorker.instances).toHaveLength(0)
    engine.dispose()
  })

  it('falls back to local mode when Worker is unavailable or construction fails', () => {
    vi.stubGlobal('Worker', undefined)
    const noWorker = createPreviewEngine({ ...makeOptions() })
    expect(noWorker.mode).toBe('local')
    noWorker.dispose()

    vi.stubGlobal('Worker', class {})
    workerMock.FakeWorker.shouldThrow = true
    const failed = createPreviewEngine({ ...makeOptions() })
    expect(failed.mode).toBe('local')
    failed.dispose()
  })

  it('reports local init and edit failures through onError', () => {
    let explode = false
    const plugin: MarkeditPlugin = {
      name: 'explode',
      setupMarkdownIt(md: MarkdownIt) {
        md.renderer.rules.paragraph_open = () => {
          if (explode) throw new Error('render failed')
          return '<p>'
        }
      },
    }
    const options = makeOptions({ plugins: [plugin] })
    const engine = createPreviewEngine({ ...options, preferWorker: false })

    engine.init('first', 1)
    expect(options.onInit).toHaveBeenCalledTimes(1)

    explode = true
    expect(() => engine.applyEdit({ from: 0, to: 0, insert: 'x' }, 2)).not.toThrow()
    expect(options.onError).toHaveBeenCalledTimes(1)
    expect((options.onError.mock.calls[0]![0] as Error).message).toBe('render failed')
    expect(options.onPatch).not.toHaveBeenCalled()

    engine.init('second', 1)
    expect(options.onError).toHaveBeenCalledTimes(2)
    expect(options.onInit).toHaveBeenCalledTimes(1)
    engine.dispose()
  })

  it('reuses the local engine instance for concurrent versions without errors', () => {
    const options = makeOptions()
    const engine = createPreviewEngine({ ...options, preferWorker: false })
    engine.init('alpha', 1)
    engine.init('beta', 2)
    expect(options.onInit).toHaveBeenCalledTimes(2)
    expect(options.onError).not.toHaveBeenCalled()
    engine.dispose()
  })

  it('bridges the worker protocol in worker mode', () => {
    vi.stubGlobal('Worker', class {})
    const options = makeOptions()
    const engine = createPreviewEngine({ ...options })
    expect(engine.mode).toBe('worker')
    expect(workerMock.FakeWorker.instances).toHaveLength(1)
    const worker = workerMock.FakeWorker.instances[0]!

    engine.init('doc', 1)
    engine.applyEdit({ from: 0, to: 0, insert: 'x' }, 2)
    expect(worker.posted).toEqual([
      { type: 'init', doc: 'doc', version: 1 },
      { type: 'edit', edit: { from: 0, to: 0, insert: 'x' }, version: 2 },
    ])

    const blocks = [makeBlock(1, 0, '<p>doc</p>')]
    worker.onmessage?.({ data: { type: 'init-result', blocks, version: 1 } } as MessageEvent)
    expect(options.onInit).toHaveBeenCalledWith(blocks, 1)

    const patch: BlockPatch = {
      start: 0,
      deleteCount: 1,
      blocks: [makeBlock(2, 0, '<p>x</p>')],
      lineDelta: 0,
      version: 2,
      totalLines: 1,
    }
    worker.onmessage?.({ data: { type: 'patch', patch } } as MessageEvent)
    expect(options.onPatch).toHaveBeenCalledWith(patch)

    worker.onmessage?.({ data: { type: 'resync' } } as MessageEvent)
    expect(options.onResync).toHaveBeenCalledTimes(1)

    worker.onmessage?.({ data: { type: 'error', message: 'parser failed' } } as MessageEvent)
    expect(options.onError).toHaveBeenCalledTimes(1)
    expect((options.onError.mock.calls[0]![0] as Error).message).toBe('parser failed')

    worker.onerror?.({ message: 'worker crashed' } as ErrorEvent)
    expect((options.onError.mock.calls[1]![0] as Error).message).toBe('worker crashed')
    worker.onerror?.({ message: '' } as ErrorEvent)
    expect((options.onError.mock.calls[2]![0] as Error).message).toBe('Preview worker failed')

    engine.dispose()
    expect(worker.terminated).toBe(true)
    expect(worker.onmessage).toBeNull()
    expect(worker.onerror).toBeNull()
  })

  it('exposes stable injection keys', () => {
    expect(typeof EditChannelKey).toBe('symbol')
    expect(typeof PreviewRootKey).toBe('symbol')
    expect(EditChannelKey.description).toBe('markedit-edit-channel')
    expect(PreviewRootKey.description).toBe('markedit-preview-root')
  })
})
