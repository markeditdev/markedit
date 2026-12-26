import MarkdownIt from 'markdown-it'
import type { Options, Token } from 'markdown-it'
import type { MarkeditPlugin } from '../types'

export type RenderEnv = Record<string, unknown>

export interface MarkdownRendererOptions {
  html?: boolean
  linkify?: boolean
  breaks?: boolean
  typographer?: boolean
}

export interface MarkdownRenderer {
  readonly md: MarkdownIt
  readonly plugins: readonly MarkeditPlugin[]
  /** Parse Markdown into a token stream. Kept separate from rendering so later
   * phases can reuse tokens for incremental parsing and virtual scrolling. */
  parse(markdown: string, env?: RenderEnv): Token[]
  /** Render a parsed token stream, running every async `transformHtml` hook. */
  renderTokens(tokens: Token[], env?: RenderEnv, markdown?: string): Promise<string>
  /** Convenience parse + render. */
  render(markdown: string): Promise<string>
  dispose(): void
}

/**
 * Creates an isolated markdown-it instance with the given plugins applied.
 * The renderer is intentionally decoupled from Vue so it can later run inside
 * a Web Worker or in a standalone `MdPreview` component.
 */
export function createMarkdownRenderer(
  plugins: MarkeditPlugin[] = [],
  options: MarkdownRendererOptions = {},
): MarkdownRenderer {
  const md = new MarkdownIt({
    html: options.html ?? true,
    linkify: options.linkify ?? true,
    breaks: options.breaks ?? false,
    typographer: options.typographer ?? false,
  })

  for (const plugin of plugins) {
    plugin.setupMarkdownIt?.(md)
  }

  const transformers = plugins
    .filter((plugin) => typeof plugin.transformHtml === 'function')
    .map((plugin) => plugin.transformHtml!.bind(plugin))

  function parse(markdown: string, env: RenderEnv = {}): Token[] {
    env.markdown = markdown
    return md.parse(markdown, env)
  }

  async function renderTokens(tokens: Token[], env: RenderEnv = {}, markdown = ''): Promise<string> {
    let html = md.renderer.render(tokens, md.options as Options, env)
    for (const transform of transformers) {
      html = await transform(html, markdown)
    }
    return html
  }

  async function render(markdown: string): Promise<string> {
    const env: RenderEnv = {}
    const tokens = parse(markdown, env)
    return renderTokens(tokens, env, markdown)
  }

  function dispose(): void {
    for (const plugin of plugins) plugin.dispose?.()
  }

  return { md, plugins, parse, renderTokens, render, dispose }
}
