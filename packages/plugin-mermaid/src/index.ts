import type { MarkeditPlugin, PreviewBlock, ResolvedTheme } from '@markedits/markedit'

export interface MermaidPluginOptions {
  /** Mermaid theme; `'auto'` follows the markedit light/dark theme (default). */
  theme?: 'auto' | 'default' | 'dark' | 'forest' | 'neutral' | 'base'
  /** Mermaid security level (default `'strict'`). */
  securityLevel?: 'strict' | 'loose' | 'antiscript' | 'sandbox'
  /** Extra options passed to `mermaid.initialize` on first render. */
  mermaidConfig?: Record<string, unknown>
}

export interface MermaidBlockMatch {
  pre: HTMLElement
  code: HTMLElement
  source: string
}

const MERMAID_LANGUAGE_PATTERN = /(?:^|\s)language-mermaid(?:\s|$)/

/** True when a `<code>` element class list denotes a mermaid fence. */
export function isMermaidClassName(className: string): boolean {
  return MERMAID_LANGUAGE_PATTERN.test(className)
}

/** Finds mermaid code blocks inside a mounted preview block. */
export function findMermaidBlocks(root: ParentNode): MermaidBlockMatch[] {
  const matches: MermaidBlockMatch[] = []
  const codeNodes = root.querySelectorAll<HTMLElement>('pre > code')
  for (const code of codeNodes) {
    if (!isMermaidClassName(code.className)) continue
    const pre = code.parentElement
    if (!pre) continue
    matches.push({ pre, code, source: code.textContent ?? '' })
  }
  return matches
}

let styleInjected = false
const STYLE_ID = 'markedit-mermaid-styles'

function injectMermaidStyles(): void {
  if (styleInjected || typeof document === 'undefined') return
  if (document.getElementById(STYLE_ID)) {
    styleInjected = true
    return
  }
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = `
.markedit-mermaid { margin: 0.75em 0; padding: 12px; border: 1px solid var(--mk-border-muted, #e5e7eb); border-radius: var(--mk-radius, 8px); background: var(--mk-code-bg, transparent); overflow-x: auto; }
.markedit-mermaid svg { display: block; max-width: 100%; height: auto; margin: 0 auto; }
.markedit-mermaid-error { margin: 0.75em 0; padding: 8px 10px; border: 1px solid #d1242f; border-radius: var(--mk-radius-sm, 6px); color: #d1242f; font-family: var(--mk-font-mono, monospace); font-size: 12px; white-space: pre-wrap; }
`
  document.head.appendChild(style)
  styleInjected = true
}

type MermaidModule = {
  default: {
    initialize: (config: Record<string, unknown>) => void
    render: (id: string, text: string) => Promise<{ svg: string; bindFunctions?: (el: Element) => void }>
  }
}

let mermaidPromise: Promise<MermaidModule['default']> | null = null

function loadMermaid(): Promise<MermaidModule['default']> {
  if (!mermaidPromise) {
    mermaidPromise = import('mermaid').then((mod) => {
      const mermaid = (mod as unknown as MermaidModule).default ?? (mod as unknown as MermaidModule['default'])
      return mermaid
    })
  }
  return mermaidPromise
}

function resolveMermaidTheme(option: MermaidPluginOptions['theme'], theme: ResolvedTheme): string {
  if (!option || option === 'auto') return theme === 'dark' ? 'dark' : 'default'
  return option
}

let renderCounter = 0

async function renderMermaidBlock(
  match: MermaidBlockMatch,
  blockId: number,
  theme: ResolvedTheme,
  options: MermaidPluginOptions,
): Promise<void> {
  const { pre, source } = match
  if (!source.trim()) return
  const mermaid = await loadMermaid()
  injectMermaidStyles()
  const id = `markedit-mermaid-${blockId}-${renderCounter++}`
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: options.securityLevel ?? 'strict',
    theme: resolveMermaidTheme(options.theme, theme),
    ...options.mermaidConfig,
  })

  try {
    const { svg, bindFunctions } = await mermaid.render(id, source)
    if (!pre.isConnected) return
    const container = pre.ownerDocument.createElement('div')
    container.className = 'markedit-mermaid'
    container.dataset.mermaidRendered = 'true'
    container.innerHTML = svg
    pre.replaceWith(container)
    try {
      bindFunctions?.(container)
    } catch {
      // Interactive bindings are optional.
    }
  } catch (error) {
    if (!pre.isConnected) return
    const doc = pre.ownerDocument
    const message = error instanceof Error ? error.message : String(error)
    const box = doc.createElement('div')
    box.className = 'markedit-mermaid-error'
    box.setAttribute('role', 'alert')
    box.textContent = `Mermaid render failed: ${message}`
    pre.parentNode?.insertBefore(box, pre)
    // Mermaid may leave an error element in the body when rendering fails.
    const stray = doc.getElementById(`d${id}`) ?? doc.getElementById(id)
    if (stray && stray !== pre) stray.remove()
  }
}

function scheduleMermaidRendering(
  root: HTMLElement,
  block: PreviewBlock,
  context: Parameters<NonNullable<MarkeditPlugin['onBlockMount']>>[2],
  options: MermaidPluginOptions,
): void {
  const matches = findMermaidBlocks(root)
  if (matches.length === 0) return
  for (const match of matches) {
    if (match.pre.dataset.mermaidPending === 'true') continue
    match.pre.dataset.mermaidPending = 'true'
    context.whenVisible(async () => {
      try {
        await renderMermaidBlock(match, block.id, context.theme, options)
      } catch (error) {
        delete match.pre.dataset.mermaidPending
        console.warn('[markedit] mermaid failed to load', error)
      }
    })
  }
}

/**
 * Mermaid diagram plugin.
 *
 * `mermaid` is imported via dynamic `import()` only when a mermaid code block
 * scrolls into the viewport. Markdown without mermaid fences never loads the
 * library, and blocks outside the viewport are not processed ahead of time.
 */
export function mermaidPlugin(options: MermaidPluginOptions = {}): MarkeditPlugin {
  return {
    name: '@markedits/plugin-mermaid',
    onBlockMount(el, block, context) {
      scheduleMermaidRendering(el, block, context, options)
    },
  }
}

export const createMermaidPlugin = mermaidPlugin
