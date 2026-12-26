// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BlockMountContext, PreviewBlock } from '@markedits/markedit'

const mermaidMock = vi.hoisted(() => ({
  initialize: vi.fn(),
  render: vi.fn(),
}))

vi.mock('mermaid', () => ({ default: mermaidMock }))

import { createMermaidPlugin, findMermaidBlocks, mermaidPlugin } from '../src/index'

function makeBlock(id: number, source: string): PreviewBlock {
  return { id, startLine: 0, endLine: 3, html: '', textLength: 0, source }
}

function makeContext(theme: 'light' | 'dark' = 'light') {
  const tasks: Promise<void>[] = []
  const context: BlockMountContext = {
    theme,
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
  return { context, tasks }
}

function createRoot(inner: string): HTMLElement {
  const root = document.createElement('div')
  root.innerHTML = inner
  document.body.appendChild(root)
  return root
}

async function flushUntil(predicate: () => boolean): Promise<void> {
  for (let i = 0; i < 10 && !predicate(); i += 1) {
    await Promise.resolve()
  }
}

beforeEach(() => {
  mermaidMock.initialize.mockReset()
  mermaidMock.render.mockReset()
  document.body.innerHTML = ''
})

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('@markedits/plugin-mermaid rendering', () => {
  it('renders a visible mermaid block, replacing the code fence', async () => {
    const bindFunctions = vi.fn()
    mermaidMock.render.mockResolvedValue({
      svg: '<svg id="diagram">ok</svg>',
      bindFunctions,
    })
    const root = createRoot('<pre><code class="language-mermaid">graph TD; A--&gt;B;</code></pre>')
    const { context, tasks } = makeContext('dark')

    mermaidPlugin({ mermaidConfig: { fontFamily: 'monospace' } }).onBlockMount!(
      root,
      makeBlock(7, 'graph TD; A-->B;'),
      context,
    )
    expect(root.querySelector('pre')!.dataset.mermaidPending).toBe('true')
    expect(tasks).toHaveLength(1)
    await tasks[0]

    expect(mermaidMock.initialize).toHaveBeenCalledWith({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'dark',
      fontFamily: 'monospace',
    })
    expect(mermaidMock.render).toHaveBeenCalledWith(
      expect.stringMatching(/^markedit-mermaid-7-\d+$/),
      'graph TD; A-->B;',
    )
    const rendered = root.querySelector<HTMLElement>('.markedit-mermaid')
    expect(rendered).not.toBeNull()
    expect(rendered!.dataset.mermaidRendered).toBe('true')
    expect(rendered!.querySelector('svg#diagram')).not.toBeNull()
    expect(root.querySelector('pre')).toBeNull()
    expect(bindFunctions).toHaveBeenCalledWith(rendered)
    expect(document.getElementById('markedit-mermaid-styles')).not.toBeNull()
  })

  it('resolves auto light theme to default and applies explicit options', async () => {
    mermaidMock.render.mockResolvedValue({ svg: '<svg></svg>' })
    const autoRoot = createRoot('<pre><code class="language-mermaid">graph LR; A--&gt;B;</code></pre>')
    const auto = makeContext('light')
    mermaidPlugin().onBlockMount!(autoRoot, makeBlock(1, 'graph LR; A-->B;'), auto.context)
    await auto.tasks[0]
    expect(mermaidMock.initialize).toHaveBeenLastCalledWith({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'default',
    })
    expect(autoRoot.querySelector('svg')).not.toBeNull()

    const forestRoot = createRoot('<pre><code class="language-mermaid">graph TD; X--&gt;Y;</code></pre>')
    const forest = makeContext('light')
    mermaidPlugin({ theme: 'forest', securityLevel: 'loose' }).onBlockMount!(
      forestRoot,
      makeBlock(2, 'graph TD; X-->Y;'),
      forest.context,
    )
    await forest.tasks[0]
    expect(mermaidMock.initialize).toHaveBeenLastCalledWith({
      startOnLoad: false,
      securityLevel: 'loose',
      theme: 'forest',
    })
  })

  it('ignores failures from optional bindFunctions', async () => {
    mermaidMock.render.mockResolvedValue({
      svg: '<svg></svg>',
      bindFunctions: () => {
        throw new Error('bind failed')
      },
    })
    const root = createRoot('<pre><code class="language-mermaid">graph TD; A--&gt;B;</code></pre>')
    const { context, tasks } = makeContext('light')
    mermaidPlugin().onBlockMount!(root, makeBlock(3, 'graph TD; A-->B;'), context)
    await tasks[0]
    expect(root.querySelector('.markedit-mermaid svg')).not.toBeNull()
  })

  it('skips empty sources and blocks already pending', async () => {
    const root = createRoot('<pre><code class="language-mermaid">   </code></pre>')
    const { context, tasks } = makeContext('light')
    const plugin = mermaidPlugin()
    plugin.onBlockMount!(root, makeBlock(4, '   '), context)
    // Second mount of the same block does not schedule duplicate work.
    plugin.onBlockMount!(root, makeBlock(4, '   '), context)
    expect(tasks).toHaveLength(1)
    await tasks[0]
    expect(mermaidMock.render).not.toHaveBeenCalled()
    expect(root.querySelector('pre')!.dataset.mermaidPending).toBe('true')
  })

  it('shows an alert on render errors and removes mermaid stray nodes', async () => {
    const errorRoot = createRoot('<pre><code class="language-mermaid">bad</code></pre>')
    mermaidMock.render.mockImplementationOnce((id: string) => {
      const stray = document.createElement('div')
      stray.id = `d${id}`
      document.body.appendChild(stray)
      return Promise.reject(new Error('bad diagram'))
    })
    const first = makeContext('light')
    mermaidPlugin().onBlockMount!(errorRoot, makeBlock(5, 'bad'), first.context)
    await first.tasks[0]
    const box = errorRoot.querySelector('.markedit-mermaid-error')
    expect(box?.getAttribute('role')).toBe('alert')
    expect(box?.textContent).toBe('Mermaid render failed: bad diagram')
    const firstId = mermaidMock.render.mock.calls[0]![0] as string
    expect(document.getElementById(`d${firstId}`)).toBeNull()
    expect(errorRoot.querySelector('pre')).not.toBeNull()

    // Non-Error rejection and stray node without the `d` prefix.
    const stringRoot = createRoot('<pre><code class="language-mermaid">bad</code></pre>')
    mermaidMock.render.mockImplementationOnce((id: string) => {
      const stray = document.createElement('div')
      stray.id = id
      document.body.appendChild(stray)
      return Promise.reject('string failure')
    })
    const second = makeContext('light')
    mermaidPlugin().onBlockMount!(stringRoot, makeBlock(6, 'bad'), second.context)
    await second.tasks[0]
    expect(stringRoot.querySelector('.markedit-mermaid-error')?.textContent).toBe(
      'Mermaid render failed: string failure',
    )
    const secondId = mermaidMock.render.mock.calls[1]![0] as string
    expect(document.getElementById(secondId)).toBeNull()
  })

  it('does not touch blocks removed before rendering settles', async () => {
    let resolveRender!: (value: { svg: string }) => void
    mermaidMock.render.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRender = resolve
        }),
    )
    const root = createRoot('<pre><code class="language-mermaid">graph TD; A--&gt;B;</code></pre>')
    const { context, tasks } = makeContext('light')
    mermaidPlugin().onBlockMount!(root, makeBlock(8, 'graph TD; A-->B;'), context)
    await flushUntil(() => mermaidMock.render.mock.calls.length > 0)
    root.innerHTML = ''
    resolveRender({ svg: '<svg></svg>' })
    await tasks[0]
    expect(root.querySelector('.markedit-mermaid')).toBeNull()
    expect(root.innerHTML).toBe('')

    let rejectRender!: (reason: unknown) => void
    mermaidMock.render.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectRender = reject
        }),
    )
    const errorRoot = createRoot('<pre><code class="language-mermaid">bad</code></pre>')
    const failing = makeContext('light')
    mermaidPlugin().onBlockMount!(errorRoot, makeBlock(9, 'bad'), failing.context)
    await flushUntil(() => mermaidMock.render.mock.calls.length > 1)
    errorRoot.innerHTML = ''
    rejectRender(new Error('late failure'))
    await failing.tasks[0]
    expect(errorRoot.querySelector('.markedit-mermaid-error')).toBeNull()
  })

  it('warns and clears the pending flag when loading or initializing fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    mermaidMock.initialize.mockImplementationOnce(() => {
      throw new Error('init failed')
    })
    const root = createRoot('<pre><code class="language-mermaid">graph TD; A--&gt;B;</code></pre>')
    const { context, tasks } = makeContext('light')
    mermaidPlugin().onBlockMount!(root, makeBlock(10, 'graph TD; A-->B;'), context)
    await tasks[0]
    expect(warn).toHaveBeenCalledWith('[markedit] mermaid failed to load', expect.any(Error))
    expect(root.querySelector('pre')!.dataset.mermaidPending).toBeUndefined()
  })

  it('exports the alias and ignores code elements without a parent', () => {
    expect(createMermaidPlugin).toBe(mermaidPlugin)
    const code = document.createElement('code')
    code.className = 'language-mermaid'
    code.textContent = 'graph TD; A-->B;'
    const fakeRoot = { querySelectorAll: () => [code] } as unknown as ParentNode
    expect(findMermaidBlocks(fakeRoot)).toEqual([])
  })
})
