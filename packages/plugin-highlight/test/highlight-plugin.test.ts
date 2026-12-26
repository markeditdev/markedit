// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import MarkdownIt from 'markdown-it'
import { createMarkdownItAsync } from 'markdown-it-async'
import type { BlockMountContext, PreviewBlock } from '@markedits/markedit'
import {
  HIGHLIGHT_THEME_DARK,
  HIGHLIGHT_THEME_LIGHT,
  createMarkdownItHighlightPlugin,
  getHighlighter,
  highlightPlugin,
  highlightToHtml,
  injectHighlightStyles,
  resolveLanguage,
  setupMarkdownItAsyncHighlight,
} from '../src/index'

function makeBlock(id = 1, startLine = 0, endLine = 3): PreviewBlock {
  return { id, startLine, endLine, html: '', textLength: 0, source: '' }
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

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('@markedits/plugin-highlight language resolution', () => {
  it('handles empty, alias and loader-backed language inputs', () => {
    expect(resolveLanguage(undefined)).toBeUndefined()
    expect(resolveLanguage(null)).toBeUndefined()
    expect(resolveLanguage('')).toBeUndefined()
    expect(resolveLanguage('   ')).toBeUndefined()
    expect(resolveLanguage('txt')).toBe('text')
    expect(resolveLanguage('plain')).toBe('text')
    expect(resolveLanguage('tsx')).toBe('tsx')
    expect(resolveLanguage('dockerfile')).toBe('dockerfile')
    expect(resolveLanguage('scss')).toBe('scss')
    expect(resolveLanguage('yaml')).toBe('yaml')
  })

  it('injects the dual-theme stylesheet once', () => {
    injectHighlightStyles()
    injectHighlightStyles()
    expect(document.querySelectorAll('#markedit-shiki-styles')).toHaveLength(1)
    const style = document.getElementById('markedit-shiki-styles')!
    expect(style.textContent).toContain("[data-markedit-theme='dark']")
    expect(HIGHLIGHT_THEME_LIGHT).toBe('vitesse-light')
    expect(HIGHLIGHT_THEME_DARK).toBe('vitesse-dark')
  })
})

describe('@markedits/plugin-highlight lazy DOM highlighting', () => {
  it('highlights a code block when it becomes visible', async () => {
    const root = createRoot('<pre><code class="language-ts">const x: number = 1</code></pre>')
    const { context, tasks } = makeContext('dark')
    highlightPlugin().onBlockMount!(root, makeBlock(), context)
    expect(root.querySelector('pre')!.dataset.highlightPending).toBe('true')
    expect(tasks).toHaveLength(1)

    await tasks[0]
    const pre = root.querySelector<HTMLElement>('pre')!
    expect(pre.dataset.highlighted).toBe('true')
    expect(pre.classList.contains('shiki')).toBe(true)
    expect(pre.textContent).toContain('const')
    expect(pre.innerHTML).toContain('--shiki-dark')
  })

  it('skips blocks that do not need highlighting', () => {
    const cases = [
      '<div>no code block</div>',
      '<pre>no code child</pre>',
      '<pre><code class="language-mermaid">graph TD; A--&gt;B;</code></pre>',
      '<pre><code class="language-ts"></code></pre>',
      '<pre><code>plain without language</code></pre>',
      '<pre data-highlight-pending="true"><code class="language-ts">const a = 1</code></pre>',
      '<pre data-highlighted="true"><code class="language-ts">const a = 1</code></pre>',
    ]
    for (const html of cases) {
      const root = createRoot(html)
      const { context, tasks } = makeContext()
      highlightPlugin().onBlockMount!(root, makeBlock(), context)
      expect(tasks).toHaveLength(0)
    }

    // Respects the maxLength option.
    const longRoot = createRoot('<pre><code class="language-ts">const value = 123</code></pre>')
    const limited = makeContext()
    highlightPlugin({ maxLength: 5 }).onBlockMount!(longRoot, makeBlock(), limited.context)
    expect(limited.tasks).toHaveLength(0)

    // Text blocks are also accepted.
    const textRoot = createRoot('<pre><code class="language-text">plain text</code></pre>')
    const text = makeContext()
    highlightPlugin().onBlockMount!(textRoot, makeBlock(), text.context)
    expect(text.tasks).toHaveLength(1)
  })

  it('falls back to defaultLanguage when the fence has no class', async () => {
    const root = createRoot('<pre><code>const answer = 42</code></pre>')
    const { context, tasks } = makeContext()
    highlightPlugin({ defaultLanguage: 'js' }).onBlockMount!(root, makeBlock(), context)
    expect(tasks).toHaveLength(1)
    await tasks[0]
    expect(root.querySelector('pre')?.dataset.highlighted).toBe('true')
    expect(root.textContent).toContain('const')
  })

  it('does not replace a block that was removed while highlighting', async () => {
    const root = document.createElement('div')
    root.innerHTML = '<pre><code class="language-ts">const gone = 1</code></pre>'
    const pre = root.querySelector('pre')!
    const { context, tasks } = makeContext()
    highlightPlugin().onBlockMount!(root, makeBlock(), context)
    root.removeChild(pre)
    await tasks[0]
    expect(root.innerHTML).toBe('')
  })
})

describe('@markedits/plugin-highlight language loading', () => {
  it('loads languages on demand and reuses caches', async () => {
    const plain = await highlightToHtml('hello world')
    expect(plain).toContain('class="shiki')

    // Two concurrent requests share a single pending language load.
    const [first, second] = await Promise.all([
      highlightToHtml('package main', 'go'),
      highlightToHtml('package other', 'go'),
    ])
    expect(first).toContain('class="shiki')
    expect(second).toContain('class="shiki')
    // Already loaded languages short-circuit without a new import.
    const third = await highlightToHtml('package third', 'go')
    expect(third).toContain('package')

    // Languages preloaded directly on the highlighter are detected.
    const highlighter = await getHighlighter()
    const rust = await import('@shikijs/langs/rust')
    await highlighter.loadLanguage(rust.default)
    const rustHtml = await highlightToHtml('fn main() {}', 'rust')
    expect(rustHtml).toContain('class="shiki')
    expect(rustHtml).toContain('fn')
  }, 20_000)
})

describe('@markedits/plugin-highlight markdown-it integration', () => {
  it('creates a synchronous markdown-it highlight plugin', async () => {
    await highlightToHtml('const x = 1', 'ts')
    const highlighter = await getHighlighter()
    const plugin = createMarkdownItHighlightPlugin(highlighter)
    expect(plugin.name).toBe('@markedits/plugin-highlight/markdown-it')
    expect(typeof plugin.setupMarkdownIt).toBe('function')

    const md = new MarkdownIt()
    plugin.setupMarkdownIt!(md)
    const html = md.render('```ts\nconst x = 1\n```')
    expect(html).toContain('class="shiki')
    expect(html).toContain('--shiki-dark')

    // Custom theme overrides are forwarded.
    const custom = createMarkdownItHighlightPlugin(highlighter, {
      themes: { light: 'vitesse-dark', dark: 'vitesse-light' },
    })
    const md2 = new MarkdownIt()
    custom.setupMarkdownIt!(md2)
    const customHtml = md2.render('```ts\nconst y = 2\n```')
    expect(customHtml).toContain('class="shiki')
  }, 20_000)

  it('sets up async markdown-it highlighting', async () => {
    const md = createMarkdownItAsync()
    await setupMarkdownItAsyncHighlight(md)
    const html = await md.renderAsync('```ts\nconst a = 1\n```')
    expect(html).toContain('class="shiki')
    expect(html).toContain('--shiki-dark')

    const custom = createMarkdownItAsync()
    await setupMarkdownItAsyncHighlight(custom, {
      themes: { light: 'vitesse-dark', dark: 'vitesse-light' },
    })
    const customHtml = await custom.renderAsync('```ts\nconst b = 2\n```')
    expect(customHtml).toContain('class="shiki')
  }, 20_000)
})
