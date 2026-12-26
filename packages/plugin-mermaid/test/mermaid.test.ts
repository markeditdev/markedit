// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import {
  findMermaidBlocks,
  isMermaidClassName,
  mermaidPlugin,
} from '../src/index'

describe('@markedits/plugin-mermaid', () => {
  it('detects mermaid code fences from class names', () => {
    expect(isMermaidClassName('language-mermaid')).toBe(true)
    expect(isMermaidClassName('hljs language-mermaid extra')).toBe(true)
    expect(isMermaidClassName('language-ts')).toBe(false)
    expect(isMermaidClassName('mermaid')).toBe(false)
  })

  it('finds only mermaid blocks in preview DOM', () => {
    const root = document.createElement('div')
    root.innerHTML = `
      <pre><code class="language-mermaid">graph TD; A--&gt;B;</code></pre>
      <pre><code class="language-ts">const x = 1</code></pre>
      <pre><code class="language-mermaid">sequenceDiagram\n A-&gt;&gt;B: hi</code></pre>
    `
    const matches = findMermaidBlocks(root)
    expect(matches).toHaveLength(2)
    expect(matches[0]!.source).toContain('graph TD')
    expect(matches[1]!.source).toContain('sequenceDiagram')
  })

  it('exposes a worker-safe lazy plugin contract', () => {
    const plugin = mermaidPlugin()
    expect(plugin.name).toBe('@markedits/plugin-mermaid')
    expect(typeof plugin.onBlockMount).toBe('function')
    expect(plugin.setupMarkdownIt).toBeUndefined()
    expect(plugin.transformHtml).toBeUndefined()
  })

  it('defers rendering of mermaid blocks until visible', () => {
    const root = document.createElement('div')
    root.innerHTML = '<pre><code class="language-mermaid">graph TD; A--&gt;B;</code></pre>'
    let scheduled = 0
    mermaidPlugin().onBlockMount!(root, { id: 7, startLine: 0, endLine: 3, html: '', textLength: 0, source: '' }, {
      theme: 'dark',
      previewRoot: null,
      getBlocks: () => [],
      scrollToLine: () => {},
      getLineTop: () => 0,
      onPreviewScroll: () => () => {},
      whenVisible: () => {
        scheduled += 1
        return () => {}
      },
    })
    expect(scheduled).toBe(1)
    expect(root.querySelector('pre')!.dataset.mermaidPending).toBe('true')
  })

  it('does not schedule anything for plain code blocks', () => {
    const root = document.createElement('div')
    root.innerHTML = '<pre><code class="language-ts">const x = 1</code></pre>'
    let scheduled = 0
    mermaidPlugin().onBlockMount!(root, { id: 1, startLine: 0, endLine: 1, html: '', textLength: 0, source: '' }, {
      theme: 'light',
      previewRoot: null,
      getBlocks: () => [],
      scrollToLine: () => {},
      getLineTop: () => 0,
      onPreviewScroll: () => () => {},
      whenVisible: () => {
        scheduled += 1
        return () => {}
      },
    })
    expect(scheduled).toBe(0)
  })
})
