import { describe, expect, it, vi } from 'vitest'
import { createMarkdownRenderer } from '../src/core/renderer'
import type { MarkeditPlugin } from '../src/types'

describe('createMarkdownRenderer', () => {
  it('renders common Markdown with default options', async () => {
    const renderer = createMarkdownRenderer()
    const html = await renderer.render('# Title\n\n**bold** ~~gone~~\n\n| A | B |\n| - | - |\n| 1 | 2 |')
    expect(html).toContain('<h1>Title</h1>')
    expect(html).toContain('<strong>bold</strong>')
    expect(html).toContain('<s>gone</s>')
    expect(html).toContain('<table>')
    expect(renderer.plugins).toEqual([])
  })

  it('supports html, linkify, breaks and typographer options', async () => {
    const renderer = createMarkdownRenderer([], {
      html: false,
      linkify: false,
      breaks: true,
      typographer: true,
    })
    const html = await renderer.render('<b>raw</b>\nline https://example.com\n"quoted" --')
    expect(html).not.toContain('<b>raw</b>')
    expect(html).toContain('&lt;b&gt;raw&lt;/b&gt;')
    expect(html).toContain('<br>')
    expect(html).not.toContain('<a href="https://example.com">')
    expect(html).toContain('“quoted”')
  })

  it('runs setupMarkdownIt plugins and parses into tokens', () => {
    const plugin: MarkeditPlugin = {
      name: 'test-setup',
      setupMarkdownIt(md) {
        const original = md.renderer.rules.heading_open
        md.renderer.rules.heading_open = (tokens, idx, options, env, self) =>
          (original?.(tokens, idx, options, env, self) ?? '<h1>').replace('<h', '<h data-plugin="yes"')
      },
    }
    const renderer = createMarkdownRenderer([plugin])
    const env = {}
    const tokens = renderer.parse('# Hello', env)
    expect(env.markdown).toBe('# Hello')
    expect(tokens.length).toBeGreaterThan(0)
    expect(tokens[0]?.type).toBe('heading_open')
  })

  it('applies transformHtml hooks in order and awaits async transforms', async () => {
    const calls: string[] = []
    const plugins: MarkeditPlugin[] = [
      {
        name: 'first',
        transformHtml(html, markdown) {
          calls.push(`first:${markdown}`)
          return html.replace('Hello', 'HELLO')
        },
      },
      {
        name: 'second',
        async transformHtml(html) {
          calls.push('second')
          return html + '<!--done-->'
        },
      },
    ]
    const renderer = createMarkdownRenderer(plugins)
    const tokens = renderer.parse('Hello')
    const html = await renderer.renderTokens(tokens, {}, 'Hello')
    expect(calls).toEqual(['first:Hello', 'second'])
    expect(html).toContain('HELLO')
    expect(html).toContain('<!--done-->')
  })

  it('calls dispose on every plugin', () => {
    const disposeA = vi.fn()
    const disposeB = vi.fn()
    const renderer = createMarkdownRenderer([
      { name: 'a', dispose: disposeA },
      { name: 'b', dispose: disposeB },
    ])
    renderer.dispose()
    expect(disposeA).toHaveBeenCalledOnce()
    expect(disposeB).toHaveBeenCalledOnce()
  })
})
