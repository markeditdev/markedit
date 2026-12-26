// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import {
  highlightPlugin,
  highlightToHtml,
  parseLanguageFromClassName,
  resolveLanguage,
} from '../src/index'

const originalDocument = globalThis.document

afterEach(() => {
  if (originalDocument === undefined) {
    // Restore node environment if a test replaced document.
    // @ts-expect-error test cleanup
    delete globalThis.document
  }
})

describe('@markedits/plugin-highlight', () => {
  it('resolves common fence aliases', () => {
    expect(resolveLanguage('ts')).toBe('typescript')
    expect(resolveLanguage('TypeScript')).toBe('typescript')
    expect(resolveLanguage('py')).toBe('python')
    expect(resolveLanguage('shell')).toBe('shellscript')
    expect(resolveLanguage('unknown-lang')).toBeUndefined()
    expect(resolveLanguage('text')).toBe('text')
  })

  it('parses language from markdown-it class names', () => {
    expect(parseLanguageFromClassName('language-ts')).toBe('typescript')
    expect(parseLanguageFromClassName('hljs language-python extra')).toBe('python')
    expect(parseLanguageFromClassName('no-language')).toBeUndefined()
  })

  it('exposes a worker-safe lazy plugin contract', () => {
    const plugin = highlightPlugin()
    expect(plugin.name).toBe('@markedits/plugin-highlight')
    expect(typeof plugin.onBlockMount).toBe('function')
    // Lazy mode must not force the local markdown-it engine.
    expect(plugin.setupMarkdownIt).toBeUndefined()
    expect(plugin.transformHtml).toBeUndefined()
  })

  it('highlights code with vitesse dual themes on demand', async () => {
    const html = await highlightToHtml('const answer: number = 42', 'ts')
    expect(html).toContain('class="shiki')
    expect(html).toContain('--shiki-dark')
    expect(html).toContain('const')
    expect(html).not.toContain('undefined')
  }, 20_000)

  it('falls back to plain text for unknown languages', async () => {
    const html = await highlightToHtml('hello world', 'not-a-language')
    expect(html).toContain('hello world')
    expect(html).toContain('class="shiki')
  }, 20_000)

  it('defers highlighting until the block is visible', async () => {
    const seen: string[] = []
    const el = {
      querySelectorAll: () => [
        {
          dataset: {} as Record<string, string>,
          querySelector: () => ({ className: 'language-ts', textContent: 'const x = 1' }),
          isConnected: true,
          replaceWith: () => {},
        },
      ],
    } as unknown as HTMLElement
    const plugin = highlightPlugin()
    plugin.onBlockMount!(el, { id: 1, startLine: 0, endLine: 1, html: '', textLength: 0, source: '' }, {
      theme: 'light',
      previewRoot: null,
      getBlocks: () => [],
      scrollToLine: () => {},
      getLineTop: () => 0,
      onPreviewScroll: () => () => {},
      whenVisible(cb) {
        seen.push('scheduled')
        void cb()
        return () => {}
      },
    })
    expect(seen).toEqual(['scheduled'])
  })
})
