// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import type { PreviewBlock, PreviewContext, ScrollMetrics } from '@markedits/markedit'
import {
  createTocPlugin,
  decodeHtmlEntities,
  extractHeadings,
  slugifyHeading,
  stripHtml,
} from '../src/index'

function block(id: number, startLine: number, html: string): PreviewBlock {
  return { id, startLine, endLine: startLine + 1, html, textLength: html.length, source: html }
}

function fakeContext(lines: Record<number, number>) {
  let listener: ((metrics: ScrollMetrics) => void) | null = null
  const scrolledLines: number[] = []
  const ctx: PreviewContext = {
    previewRoot: null,
    getBlocks: () => [],
    scrollToLine: (line) => scrolledLines.push(line),
    getLineTop: (line) => lines[line] ?? 0,
    onPreviewScroll(cb) {
      listener = cb
      return () => {
        listener = null
      }
    },
  }
  return {
    ctx,
    scrolledLines,
    scroll(scrollTop: number) {
      listener?.({ scrollTop, scrollHeight: 2000, clientHeight: 500 })
    },
  }
}

describe('@markedits/plugin-toc', () => {
  it('decodes entities, strips tags and slugifies', () => {
    expect(decodeHtmlEntities('A &amp; B &#33; &#x21;')).toBe('A & B ! !')
    expect(stripHtml('<strong>Hello</strong> <em>world</em>')).toBe('Hello world')
    expect(slugifyHeading('  Hello, World!  ')).toBe('hello-world')
    expect(slugifyHeading('中文 标题')).toBe('中文-标题')
    expect(slugifyHeading('!!!')).toBe('section')
  })

  it('extracts filtered headings from block HTML', () => {
    const html = '<h1>Title</h1><p>text</p><h2 id="x">Sub &amp; One</h2><h4>Deep</h4>'
    expect(extractHeadings(html, new Set([1, 2]))).toEqual([
      { level: 1, text: 'Title' },
      { level: 2, text: 'Sub & One' },
    ])
  })

  it('builds a toc with unique ids from blocks', () => {
    const plugin = createTocPlugin()
    const { ctx } = fakeContext({})
    plugin.onBlocksChange!(
      [
        block(1, 0, '<h1>Title</h1>'),
        block(2, 4, '<h2>Intro</h2>'),
        block(3, 8, '<p>no heading</p>'),
        block(4, 12, '<h2>Intro</h2>'),
      ],
      ctx,
    )
    expect(plugin.items.value).toEqual([
      { id: 'markedit-heading-title', level: 1, text: 'Title', line: 0 },
      { id: 'markedit-heading-intro', level: 2, text: 'Intro', line: 4 },
      { id: 'markedit-heading-intro-1', level: 2, text: 'Intro', line: 12 },
    ])
  })

  it('supports level filters and custom id prefix', () => {
    const plugin = createTocPlugin({ levels: [2], idPrefix: 'h-' })
    const { ctx } = fakeContext({})
    plugin.onBlocksChange!([block(1, 0, '<h1>Title</h1><h2>Section</h2>')], ctx)
    expect(plugin.items.value).toEqual([{ id: 'h-section', level: 2, text: 'Section', line: 0 }])
  })

  it('tracks the active heading while the preview scrolls', () => {
    const plugin = createTocPlugin({ scrollOffset: 50 })
    const helper = fakeContext({ 0: 0, 4: 300, 12: 900 })
    plugin.onBlocksChange!(
      [
        block(1, 0, '<h1>Title</h1>'),
        block(2, 4, '<h2>Intro</h2>'),
        block(4, 12, '<h2>End</h2>'),
      ],
      helper.ctx,
    )
    expect(plugin.activeId.value).toBe('markedit-heading-title')
    helper.scroll(260)
    expect(plugin.activeId.value).toBe('markedit-heading-intro')
    helper.scroll(1000)
    expect(plugin.activeId.value).toBe('markedit-heading-end')
  })

  it('scrolls to heading source lines and assigns DOM ids on mount', () => {
    const plugin = createTocPlugin()
    const helper = fakeContext({ 0: 0, 4: 200 })
    plugin.onBlocksChange!(
      [block(1, 0, '<h1>Title</h1>'), block(2, 4, '<h2>Intro</h2>')],
      helper.ctx,
    )
    plugin.scrollTo('markedit-heading-intro')
    expect(helper.scrolledLines).toEqual([4])
    expect(plugin.activeId.value).toBe('markedit-heading-intro')

    const el = document.createElement('div')
    el.innerHTML = '<h2>Intro</h2>'
    plugin.onBlockMount!(el, block(2, 4, '<h2>Intro</h2>'), {
      theme: 'light',
      previewRoot: null,
      getBlocks: () => [],
      scrollToLine: () => {},
      getLineTop: () => 0,
      onPreviewScroll: () => () => {},
      whenVisible: () => () => {},
    })
    expect(el.querySelector('h2')!.id).toBe('markedit-heading-intro')
  })

  it('cleans up on dispose', () => {
    const plugin = createTocPlugin()
    const helper = fakeContext({ 0: 0 })
    plugin.onBlocksChange!([block(1, 0, '<h1>T</h1>')], helper.ctx)
    plugin.dispose!()
    expect(plugin.items.value).toEqual([])
    expect(plugin.activeId.value).toBe('')
    helper.scroll(500)
    expect(plugin.activeId.value).toBe('')
  })
})

describe('@markedits/plugin-toc edge cases', () => {
  it('keeps unknown entities and invalid numeric references untouched', () => {
    expect(decodeHtmlEntities('&unknown; &#0; &#x110000; &amp;')).toBe('&unknown; &#0; &#x110000; &')
    expect(decodeHtmlEntities('&#65;&#x42;')).toBe('AB')
    expect(stripHtml('<h1>  Spaced   <em>text</em> </h1>')).toBe('Spaced text')
  })

  it('skips empty headings and suffixes duplicate ids repeatedly', () => {
    const html = '<h1>   </h1><h2>Same</h2><h2>Same</h2><h2>Same</h2><h3><em>Nested</em></h3>'
    expect(extractHeadings(html, new Set([1, 2, 3]))).toEqual([
      { level: 2, text: 'Same' },
      { level: 2, text: 'Same' },
      { level: 2, text: 'Same' },
      { level: 3, text: 'Nested' },
    ])

    const plugin = createTocPlugin({ levels: [2, 3] })
    const { ctx } = fakeContext({})
    plugin.onBlocksChange!(
      [
        block(1, 0, '<h1>Skip</h1><h2>Same</h2>'),
        block(2, 4, '<h2>Same</h2><h2>Same</h2>'),
        block(3, 8, '<h3>Deep</h3>'),
      ],
      ctx,
    )
    expect(plugin.items.value.map((item) => item.id)).toEqual([
      'markedit-heading-same',
      'markedit-heading-same-1',
      'markedit-heading-same-2',
      'markedit-heading-deep',
    ])
  })

  it('reuses cached heading extraction and only replaces items when content changes', () => {
    const plugin = createTocPlugin()
    const { ctx } = fakeContext({})
    const first = [block(1, 0, '<h1>Title</h1>'), block(2, 4, '<h2>Intro</h2>')]
    plugin.onBlocksChange!(first, ctx)
    const initialItems = plugin.items.value
    expect(initialItems).toHaveLength(2)

    // Identical blocks keep the exact same array reference.
    plugin.onBlocksChange!(
      [block(1, 0, '<h1>Title</h1>'), block(2, 4, '<h2>Intro</h2>')],
      ctx,
    )
    expect(plugin.items.value).toBe(initialItems)

    // Same length but changed text recalculates items.
    plugin.onBlocksChange!(
      [block(1, 0, '<h1>Renamed</h1>'), block(2, 4, '<h2>Intro</h2>')],
      ctx,
    )
    expect(plugin.items.value).not.toBe(initialItems)
    expect(plugin.items.value[0]?.text).toBe('Renamed')

    // Level change on cached block HTML is picked up as well.
    plugin.onBlocksChange!(
      [
        { ...block(1, 0, '<h1>Renamed</h1>'), html: '<h3>Renamed</h3>' },
        block(2, 4, '<h2>Intro</h2>'),
      ],
      ctx,
    )
    expect(plugin.items.value[0]?.level).toBe(3)

    // Changing block lines updates items.
    plugin.onBlocksChange!(
      [
        { ...block(1, 0, '<h1>Renamed</h1>'), html: '<h3>Renamed</h3>' },
        block(2, 10, '<h2>Intro</h2>'),
      ],
      ctx,
    )
    expect(plugin.items.value[1]?.line).toBe(10)

    // Removing all headings clears the active heading.
    plugin.onBlocksChange!([block(9, 0, '<p>no heading</p>')], ctx)
    expect(plugin.items.value).toEqual([])
    expect(plugin.activeId.value).toBe('')
  })

  it('handles mount hooks for filtered heading levels and missing blocks', () => {
    const plugin = createTocPlugin({ levels: [2] })
    const { ctx } = fakeContext({ 0: 0, 5: 400 })
    plugin.onBlocksChange!([
      block(1, 0, '<h1>Title</h1><h2>Section</h2>'),
      block(2, 5, '<p>body</p>'),
    ], ctx)

    const el = document.createElement('div')
    el.innerHTML = '<h1>Title</h1><h2>Section</h2>'
    plugin.onBlockMount!(el, block(1, 0, ''), {
      theme: 'light',
      previewRoot: null,
      getBlocks: () => [],
      scrollToLine: () => {},
      getLineTop: () => 0,
      onPreviewScroll: () => () => {},
      whenVisible: () => () => {},
    })
    expect(el.querySelector('h1')!.id).toBe('')
    expect(el.querySelector('h2')!.id).toBe('markedit-heading-section')

    // Blocks without mapped ids are left untouched.
    const other = document.createElement('div')
    other.innerHTML = '<h2>Other</h2>'
    plugin.onBlockMount!(other, block(2, 5, ''), {
      theme: 'light',
      previewRoot: null,
      getBlocks: () => [],
      scrollToLine: () => {},
      getLineTop: () => 0,
      onPreviewScroll: () => () => {},
      whenVisible: () => () => {},
    })
    expect(other.querySelector('h2')!.id).toBe('')

    // Unknown ids are ignored by scrollTo.
    plugin.scrollTo('missing-id')
    expect(plugin.activeId.value).toBe('markedit-heading-section')
  })
})
