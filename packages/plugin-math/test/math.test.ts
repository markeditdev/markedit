// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import {
  createMathPlugin,
  hasMathInElement,
  mathPlugin,
  renderMathInElement,
  splitMathText,
} from '../src/index'

describe('@markedits/plugin-math', () => {
  it('splits inline and display math segments', () => {
    expect(splitMathText('Euler: $e^{i\\pi}+1=0$ end')).toEqual([
      { type: 'text', value: 'Euler: ' },
      { type: 'math', value: 'e^{i\\pi}+1=0', display: false },
      { type: 'text', value: ' end' },
    ])
    expect(splitMathText('$$a^2+b^2=c^2$$')).toEqual([
      { type: 'math', value: 'a^2+b^2=c^2', display: true },
    ])
  })

  it('ignores escaped dollars and currency-like text', () => {
    expect(splitMathText('price is $5 and $6')).toEqual([{ type: 'text', value: 'price is $5 and $6' }])
    expect(splitMathText('cost \\$5 only')).toEqual([{ type: 'text', value: 'cost \\$5 only' }])
    const segments = splitMathText('a $x$ b $y$ c')
    expect(segments.filter((s) => s.type === 'math').map((s) => s.value)).toEqual(['x', 'y'])
  })

  it('respects inline/display options', () => {
    expect(splitMathText('$x$', { inline: false })).toEqual([{ type: 'text', value: '$x$' }])
    expect(splitMathText('$$x$$', { display: false })).toEqual([{ type: 'text', value: '$$x$$' }])
  })

  it('hasMathInElement skips code blocks', () => {
    const el = document.createElement('div')
    el.innerHTML = '<p>price $5</p><pre><code>$x$</code></pre>'
    // The paragraph still contains a dollar sign, so detection is true here.
    expect(hasMathInElement(el)).toBe(true)
    const codeOnly = document.createElement('div')
    codeOnly.innerHTML = '<pre><code>$x$</code></pre>'
    expect(hasMathInElement(codeOnly)).toBe(false)
  })

  it('renders inline and block math with KaTeX', async () => {
    const el = document.createElement('div')
    el.innerHTML = '<p>Inline $a^2+b^2$ and $$c^2$$ here</p>'
    await renderMathInElement(el)
    expect(el.querySelectorAll('.katex').length).toBeGreaterThan(0)
    expect(el.querySelector('.markedit-math-display')).not.toBeNull()
    expect(el.textContent).not.toContain('$a^2')
  })

  it('leaves code blocks untouched', async () => {
    const el = document.createElement('div')
    el.innerHTML = '<pre><code>$a+b$</code></pre>'
    await renderMathInElement(el)
    expect(el.querySelector('.katex')).toBeNull()
    expect(el.textContent).toBe('$a+b$')
  })

  it('exposes a worker-safe lazy plugin', () => {
    const plugin = mathPlugin()
    expect(plugin.name).toBe('@markedits/plugin-math')
    expect(typeof plugin.onBlockMount).toBe('function')
    expect(plugin.setupMarkdownIt).toBeUndefined()
    expect(plugin.transformHtml).toBeUndefined()
  })

  it('only runs when the block becomes visible', () => {
    let scheduled = 0
    const el = document.createElement('div')
    el.innerHTML = '<p>math $x$</p>'
    mathPlugin().onBlockMount!(el, { id: 1, startLine: 0, endLine: 1, html: '', textLength: 0, source: '$x$' }, {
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
    expect(scheduled).toBe(1)
  })
})

describe('@markedits/plugin-math edge cases', () => {
  it('handles tricky math delimiters and escapes', () => {
    expect(splitMathText('$$  a + b  $$')).toEqual([
      { type: 'math', value: 'a + b', display: true },
    ])
    expect(splitMathText('$ x$ and $y $ and $z\n$')).toEqual([
      { type: 'text', value: '$ x$ and $y $ and $z\n$' },
    ])
    expect(splitMathText('$$unclosed')).toEqual([{ type: 'text', value: '$$unclosed' }])
    expect(splitMathText('$$$$')).toEqual([{ type: 'text', value: '$$$$' }])
    expect(splitMathText('$$a \\$$ b$$')).toEqual([
      { type: 'math', value: 'a \\$$ b', display: true },
    ])
    expect(splitMathText('a \\\\$x$')).toEqual([
      { type: 'text', value: 'a \\\\' },
      { type: 'math', value: 'x', display: false },
    ])
    expect(splitMathText('$x$ and $$y$$')).toEqual([
      { type: 'math', value: 'x', display: false },
      { type: 'text', value: ' and ' },
      { type: 'math', value: 'y', display: true },
    ])
    expect(splitMathText('')).toEqual([])
  })

  it('skips math inside katex output and non-content nodes', () => {
    const el = document.createElement('div')
    el.innerHTML =
      '<span class="katex">$skip$</span><span class="katex-display">$skip$</span><script>$skip$</script><p>real $x$</p><!-- $comment$ -->'
    expect(hasMathInElement(el)).toBe(true)

    const onlySkipped = document.createElement('div')
    onlySkipped.innerHTML =
      '<span class="katex">$skip$</span><span class="katex-display">$skip$</span><script>$skip$</script><style>$skip$</style><pre><code>$skip$</code></pre>'
    expect(hasMathInElement(onlySkipped)).toBe(false)
  })

  it('leaves elements without text or valid math unchanged', async () => {
    const empty = document.createElement('div')
    await renderMathInElement(empty)
    expect(empty.innerHTML).toBe('')

    const noMath = document.createElement('div')
    noMath.innerHTML = '<p>price $ 5 and $x</p>'
    await renderMathInElement(noMath)
    expect(noMath.textContent).toBe('price $ 5 and $x')

    const disabled = document.createElement('div')
    disabled.innerHTML = '<p>$x$ and $$y$$</p>'
    await renderMathInElement(disabled, { inline: false, display: false })
    expect(disabled.textContent).toBe('$x$ and $$y$$')
  })

  it('supports custom KaTeX options and surfaces strict errors', async () => {
    const el = document.createElement('div')
    el.innerHTML = '<p>$\\RR$</p>'
    await renderMathInElement(el, {
      katexOptions: { macros: { '\\RR': '\\mathbb{R}' } },
    })
    expect(el.querySelector('.katex')).not.toBeNull()
    expect(el.textContent).toContain('R')

    const invalid = document.createElement('div')
    invalid.innerHTML = '<p>$\\frac{1}$</p>'
    await expect(renderMathInElement(invalid, { throwOnError: true })).rejects.toThrow()
  })

  it('warns when the lazy plugin callback fails but ignores non-math blocks', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const tasks: Promise<void>[] = []
    const context = {
      theme: 'light' as const,
      previewRoot: null,
      getBlocks: () => [],
      scrollToLine: () => {},
      getLineTop: () => 0,
      onPreviewScroll: () => () => {},
      whenVisible(cb: () => void | Promise<void>) {
        tasks.push(Promise.resolve(cb()))
        return () => {}
      },
    }

    // Source has no dollar sign and element has none either: nothing scheduled.
    const plain = document.createElement('div')
    plain.innerHTML = '<p>plain</p>'
    mathPlugin().onBlockMount!(plain, { id: 1, startLine: 0, endLine: 1, html: '', textLength: 0, source: 'plain' }, context)
    expect(tasks).toHaveLength(0)

    // Source mentions math but the rendered DOM does not: callback exits early.
    const stale = document.createElement('div')
    stale.innerHTML = '<p>plain</p>'
    mathPlugin().onBlockMount!(stale, { id: 2, startLine: 0, endLine: 1, html: '', textLength: 0, source: '$x$' }, context)
    await tasks.pop()
    expect(stale.textContent).toBe('plain')

    // Rendering failure is caught and reported.
    const broken = document.createElement('div')
    broken.innerHTML = '<p>$\\frac{1}$</p>'
    mathPlugin({ throwOnError: true }).onBlockMount!(
      broken,
      { id: 3, startLine: 0, endLine: 1, html: '', textLength: 0, source: '$\\frac{1}$' },
      context,
    )
    await tasks.pop()
    expect(warn).toHaveBeenCalledWith('[markedit] math rendering failed', expect.any(Error))
  })

  it('renders math through the plugin whenVisible hook and exports the alias', async () => {
    expect(createMathPlugin).toBe(mathPlugin)
    const el = document.createElement('div')
    el.innerHTML = '<p>Inline $a+b$</p>'
    let task: Promise<void> | undefined
    mathPlugin().onBlockMount!(el, { id: 4, startLine: 0, endLine: 1, html: '', textLength: 0, source: '$a+b$' }, {
      theme: 'dark',
      previewRoot: null,
      getBlocks: () => [],
      scrollToLine: () => {},
      getLineTop: () => 0,
      onPreviewScroll: () => () => {},
      whenVisible(cb) {
        task = Promise.resolve(cb())
        return () => {}
      },
    })
    await task
    expect(el.querySelector('.katex')).not.toBeNull()
    expect(document.getElementById('markedit-katex-styles')).not.toBeNull()
  })
})
