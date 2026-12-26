// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BlockMountContext, PreviewBlock } from '@markedits/markedit'

vi.mock('@shikijs/markdown-it/core', () => ({ fromHighlighter: vi.fn(() => vi.fn()) }))
vi.mock('@shikijs/markdown-it/async', () => ({ fromAsyncCodeToHtml: vi.fn(() => vi.fn()) }))
vi.mock('shiki/core', () => ({
  createHighlighterCore: vi.fn(async () => {
    throw new Error('shiki unavailable')
  }),
}))

import { highlightPlugin, highlightToHtml, injectHighlightStyles } from '../src/index'

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('@markedits/plugin-highlight failures', () => {
  it('reuses an existing stylesheet tag instead of injecting a duplicate', () => {
    const existing = document.createElement('style')
    existing.id = 'markedit-shiki-styles'
    existing.textContent = '/* existing */'
    document.head.appendChild(existing)

    injectHighlightStyles()
    expect(document.querySelectorAll('#markedit-shiki-styles')).toHaveLength(1)
    expect(document.getElementById('markedit-shiki-styles')).toBe(existing)
  })

  it('reports highlighter initialization failures and clears the pending flag', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await expect(highlightToHtml('const x = 1', 'ts')).rejects.toThrow('shiki unavailable')

    const root = document.createElement('div')
    root.innerHTML = '<pre><code class="language-ts">const x = 1</code></pre>'
    document.body.appendChild(root)
    const pre = root.querySelector('pre')!

    const tasks: Promise<void>[] = []
    const context: BlockMountContext = {
      theme: 'light',
      previewRoot: null,
      getBlocks: () => [],
      scrollToLine: () => {},
      getLineTop: () => 0,
      onPreviewScroll: () => () => {},
      whenVisible(cb) {
        tasks.push(Promise.resolve(cb()))
        return () => {}
      },
    }
    const block: PreviewBlock = {
      id: 1,
      startLine: 0,
      endLine: 3,
      html: '',
      textLength: 0,
      source: '',
    }
    highlightPlugin().onBlockMount!(root, block, context)
    expect(tasks).toHaveLength(1)
    await tasks[0]

    expect(warn).toHaveBeenCalledWith('[markedit] highlight failed for 0:3', expect.any(Error))
    expect(pre.dataset.highlightPending).toBeUndefined()
    expect(root.querySelector('pre')).toBe(pre)
  })
})
