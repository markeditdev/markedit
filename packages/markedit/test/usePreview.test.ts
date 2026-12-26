import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref, type EffectScope } from 'vue'
import type { MarkdownIt } from 'markdown-it'
import { usePreview } from '../src/composables/usePreview'
import type { DocumentEdit, EditChannel, MarkeditPlugin } from '../src/types'

let scope: EffectScope

beforeEach(() => {
  scope = effectScope()
})

afterEach(() => {
  scope.stop()
  vi.restoreAllMocks()
})

function createChannel(initialDoc: string, initialVersion = 1) {
  let doc = initialDoc
  let version = initialVersion
  let listener: ((edit: DocumentEdit, version: number) => void) | null = null
  let onSubscribe: ((emit: (edit: DocumentEdit, version: number) => void) => void) | null = null

  const channel: EditChannel = {
    subscribe(callback) {
      listener = callback
      if (onSubscribe) onSubscribe((edit, editVersion) => callback(edit, editVersion))
      return () => {
        if (listener === callback) listener = null
      }
    },
    getSnapshot: () => ({ doc, version }),
  }

  return {
    channel,
    emit(edit: DocumentEdit, editVersion: number) {
      listener?.(edit, editVersion)
    },
    setSnapshot(nextDoc: string, nextVersion: number) {
      doc = nextDoc
      version = nextVersion
    },
    setOnSubscribe(fn: typeof onSubscribe) {
      onSubscribe = fn
    },
    hasListener: () => listener !== null,
  }
}

describe('usePreview', () => {
  it('renders and re-renders a reactive Markdown source with the local engine', async () => {
    const source = ref('# Title\n\nBody')
    const preview = scope.run(() => usePreview({ source, worker: false }))!

    expect(preview.mode.value).toBe('local')
    expect(preview.version.value).toBe(1)
    expect(preview.isRendering.value).toBe(false)
    expect(preview.error.value).toBeNull()
    expect(preview.blocks.value).toHaveLength(2)
    expect(preview.blocks.value[0]?.html).toContain('Title')

    source.value = '# Title\n\nUpdated\n\nTail'
    await nextTick()
    expect(preview.version.value).toBe(2)
    expect(preview.blocks.value).toHaveLength(3)
    expect(preview.blocks.value.map((block) => block.source)).toContain('Updated')

    // Unchanged source does not re-init.
    source.value = '# Title\n\nUpdated\n\nTail'
    await nextTick()
    expect(preview.version.value).toBe(2)

    preview.resync()
    expect(preview.version.value).toBe(3)
    expect(preview.blocks.value).toHaveLength(3)

    preview.dispose()
    expect(preview.blocks.value).toEqual([])
    source.value = 'after dispose'
    await nextTick()
    // Engine is gone, nothing should update or throw.
    expect(preview.blocks.value).toEqual([])
    preview.resync()
    expect(preview.version.value).toBe(3)
  })

  it('runs transformHtml plugins and reports transform errors', async () => {
    const errorSpy = vi.fn()
    const plugins = ref<MarkeditPlugin[]>([
      {
        name: 'decorate',
        transformHtml(html, markdown, block) {
          if (markdown.includes('skip')) return html
          return html.replace('<p>', `<p data-start="${block?.startLine}">`)
        },
      },
      {
        name: 'broken',
        transformHtml() {
          throw new Error('transform boom')
        },
      },
    ])
    const source = ref('one\n\ntwo\n\nskip')
    const preview = scope.run(() =>
      usePreview({ source, plugins, worker: false, onError: errorSpy }),
    )!

    const paragraphs = preview.blocks.value.filter((block) => block.html.includes('<p'))
    expect(paragraphs).toHaveLength(3)
    expect(paragraphs[0]?.html).toContain('data-start="0"')
    expect(paragraphs[2]?.html).not.toContain('data-start')
    expect(paragraphs[0]?.textLength).toBe(4) // "one\n" visible characters
    expect(errorSpy).toHaveBeenCalled()

    // Changing the plugin list reconnects and re-renders with the new transform.
    const wrap: MarkeditPlugin = {
      name: 'wrap',
      transformHtml: (html) => `<div class="block">${html}</div>`,
    }
    plugins.value = [wrap]
    await nextTick()
    expect(preview.error.value).toBeNull()
    expect(preview.blocks.value[0]?.html).toContain('<div class="block">')
    expect(preview.blocks.value[0]?.html.startsWith('<div class="block">')).toBe(true)
    preview.dispose()
  })

  it('reports engine errors to consumers', () => {
    const onError = vi.fn()
    const plugin: MarkeditPlugin = {
      name: 'explode',
      setupMarkdownIt(md: MarkdownIt) {
        md.renderer.rules.paragraph_open = () => {
          throw new Error('render exploded')
        }
      },
    }
    const preview = scope.run(() =>
      usePreview({ source: ref('text'), plugins: [plugin], worker: false, onError }),
    )!

    expect(preview.error.value).toBeInstanceOf(Error)
    expect((preview.error.value as Error).message).toBe('render exploded')
    expect(preview.isRendering.value).toBe(false)
    expect(preview.blocks.value).toEqual([])
    expect(onError).toHaveBeenCalledTimes(1)
    // Resync still routes through the failing engine and refreshes the error.
    preview.resync()
    expect(onError).toHaveBeenCalledTimes(2)
    preview.dispose()
  })

  it('consumes an edit channel incrementally with resync on version gaps', () => {
    const helper = createChannel('# A\n\nB', 1)
    const onError = vi.fn()
    const preview = scope.run(() =>
      usePreview({ editSource: helper.channel, worker: false, onError }),
    )!

    expect(preview.blocks.value).toHaveLength(2)
    expect(preview.version.value).toBe(1)
    expect(preview.blocks.value[1]?.source).toBe('B')

    // Incremental edit at the next version applies a patch.
    helper.emit({ from: 5, to: 6, insert: 'C' }, 2)
    expect(preview.version.value).toBe(2)
    expect(preview.blocks.value[1]?.source).toBe('C')

    // Duplicate/stale versions are ignored.
    helper.emit({ from: 0, to: 0, insert: 'ignored' }, 2)
    expect(preview.version.value).toBe(2)

    // Out-of-order version triggers a full resync from the latest snapshot.
    helper.setSnapshot('# A\n\nC\n\nD', 5)
    helper.emit({ from: 0, to: 0, insert: 'gap' }, 7)
    expect(preview.version.value).toBe(5)
    expect(preview.blocks.value).toHaveLength(3)
    expect(preview.blocks.value[2]?.source).toBe('D')

    preview.resync()
    expect(preview.version.value).toBe(5)

    preview.dispose()
    expect(helper.hasListener()).toBe(false)
    helper.emit({ from: 0, to: 0, insert: 'late' }, 6)
    expect(preview.version.value).toBe(5)
  })

  it('replays edits emitted while subscribing and resyncs on gaps', () => {
    const helper = createChannel('# A\n\nB', 1)
    helper.setOnSubscribe((emit) => {
      // Simulates an edit emitted before the snapshot is taken.
      emit({ from: 5, to: 6, insert: 'C' }, 2)
    })
    const preview = scope.run(() => usePreview({ editSource: helper.channel, worker: false }))!
    expect(preview.version.value).toBe(2)
    expect(preview.blocks.value[1]?.source).toBe('C')
    preview.dispose()

    const gap = createChannel('plain', 1)
    gap.setOnSubscribe((emit) => {
      emit({ from: 0, to: 0, insert: 'x' }, 5)
    })
    const resynced = scope.run(() => usePreview({ editSource: gap.channel, worker: false }))!
    expect(resynced.version.value).toBe(1)
    expect(resynced.blocks.value[0]?.source).toBe('plain')
    resynced.dispose()
  })

  it('disposes when its effect scope stops', () => {
    const localScope = effectScope()
    const preview = localScope.run(() => usePreview({ source: ref('scope'), worker: false }))!
    expect(preview.blocks.value).toHaveLength(1)
    localScope.stop()
    expect(preview.blocks.value).toEqual([])
  })
})
