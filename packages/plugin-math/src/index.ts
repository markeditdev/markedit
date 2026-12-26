import type { KatexOptions } from 'katex'
import type { MarkeditPlugin } from '@markedits/markedit'

export interface MathPluginOptions {
  /** Enable `$...$` inline math (default `true`). */
  inline?: boolean
  /** Enable `$$...$$` display math (default `true`). */
  display?: boolean
  /** Throw on invalid TeX instead of rendering the error text in place. */
  throwOnError?: boolean
  /** Extra KaTeX render options (macros, strict, trust, …). */
  katexOptions?: KatexOptions
}

export interface MathSegment {
  type: 'text' | 'math'
  value: string
  display?: boolean
}

function isEscaped(text: string, index: number): boolean {
  let backslashes = 0
  for (let i = index - 1; i >= 0 && text.charCodeAt(i) === 92; i -= 1) backslashes += 1
  return backslashes % 2 === 1
}

/**
 * Splits plain text into literal text and math segments.
 * Supports `$$...$$` (display) and `$...$` (inline) with escaping and the
 * usual "no space just inside the delimiters" rule.
 */
export function splitMathText(
  input: string,
  options: Pick<MathPluginOptions, 'inline' | 'display'> = {},
): MathSegment[] {
  const inline = options.inline ?? true
  const display = options.display ?? true
  const segments: MathSegment[] = []
  let textStart = 0
  let i = 0

  const flushText = (end: number): void => {
    if (end > textStart) segments.push({ type: 'text', value: input.slice(textStart, end) })
  }

  while (i < input.length) {
    if (input.charCodeAt(i) !== 36 || isEscaped(input, i)) {
      i += 1
      continue
    }

    // Display math: $$...$$
    if (display && input.charCodeAt(i + 1) === 36) {
      const start = i + 2
      let close = -1
      for (let j = start; j < input.length - 1; j += 1) {
        if (input.charCodeAt(j) === 36 && input.charCodeAt(j + 1) === 36 && !isEscaped(input, j)) {
          close = j
          break
        }
      }
      if (close !== -1 && close > start) {
        flushText(i)
        segments.push({ type: 'math', value: input.slice(start, close).trim(), display: true })
        i = close + 2
        textStart = i
        continue
      }
      i += 2
      continue
    }

    // With display math disabled, keep `$$` pairs as plain text instead of
    // letting the second `$` open an inline formula.
    if (!display && input.charCodeAt(i + 1) === 36) {
      i += 2
      continue
    }

    // Inline math: $...$
    if (inline) {
      const start = i + 1
      const firstChar = input.charAt(start)
      if (firstChar && firstChar !== ' ' && firstChar !== '\t' && firstChar !== '\n') {
        let close = -1
        for (let j = start; j < input.length; j += 1) {
          const ch = input.charAt(j)
          if (ch === '\n') break
          if (ch === '$' && !isEscaped(input, j) && input.charAt(j - 1) !== ' ' && j > start) {
            close = j
            break
          }
        }
        if (close !== -1) {
          flushText(i)
          segments.push({ type: 'math', value: input.slice(start, close), display: false })
          i = close + 1
          textStart = i
          continue
        }
      }
    }
    i += 1
  }

  flushText(input.length)
  return segments
}

let styleInjected = false
const STYLE_ID = 'markedit-katex-styles'

function injectMathStyles(): void {
  if (styleInjected || typeof document === 'undefined') return
  if (document.getElementById(STYLE_ID)) {
    styleInjected = true
    return
  }
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = `
.markedit-math-inline { display: inline-block; padding: 0 1px; }
.markedit-math-display { display: block; margin: 0.75em 0; overflow-x: auto; overflow-y: hidden; text-align: center; }
.markedit-math-display .katex-display { margin: 0; }
`
  document.head.appendChild(style)
  styleInjected = true
}

const SKIP_TAGS = new Set([
  'CODE',
  'PRE',
  'SCRIPT',
  'STYLE',
  'TEXTAREA',
  'KBD',
  'SAMP',
  'SVG',
  'MATH',
  'TEX',
])

function collectTextNodes(
  node: Node,
  out: Text[],
  shouldSkipElement?: (element: Element) => boolean,
): void {
  if (node.nodeType === 3) {
    out.push(node as Text)
    return
  }
  if (node.nodeType !== 1) return
  const element = node as Element
  if (SKIP_TAGS.has(element.tagName)) return
  if (element.classList.contains('katex')) return
  if (element.classList.contains('katex-display')) return
  if (shouldSkipElement?.(element)) return
  for (let child = node.firstChild; child; child = child.nextSibling) {
    collectTextNodes(child, out, shouldSkipElement)
  }
}

/** Checks whether an element contains math-looking text outside code blocks. */
export function hasMathInElement(element: Element): boolean {
  const nodes: Text[] = []
  collectTextNodes(element, nodes)
  for (const node of nodes) {
    if (node.data.includes('$')) return true
  }
  return false
}

/**
 * Renders `$...$` / `$$...$$` math inside an element with KaTeX.
 * KaTeX is imported dynamically here, so callers only pay for it when a math
 * block actually becomes visible.
 */
export async function renderMathInElement(
  element: Element,
  options: MathPluginOptions = {},
): Promise<void> {
  const nodes: Text[] = []
  collectTextNodes(element, nodes)
  if (nodes.length === 0) return

  const mod = (await import('katex')) as unknown as {
    default?: typeof import('katex')
  }
  const katex = mod.default ?? (mod as unknown as typeof import('katex'))
  const doc = element.ownerDocument ?? document
  if (!doc) return
  injectMathStyles()

  const { inline = true, display = true, throwOnError = false, katexOptions } = options

  for (const node of nodes) {
    if (!node.data.includes('$')) continue
    const segments = splitMathText(node.data, { inline, display })
    if (!segments.some((segment) => segment.type === 'math')) continue

    const fragment = doc.createDocumentFragment()
    let renderedAny = false

    for (const segment of segments) {
      if (segment.type === 'text') {
        fragment.appendChild(doc.createTextNode(segment.value))
        continue
      }
      const span = doc.createElement('span')
      span.className = segment.display
        ? 'markedit-math markedit-math-display'
        : 'markedit-math markedit-math-inline'
      try {
        span.innerHTML = katex.renderToString(segment.value, {
          displayMode: Boolean(segment.display),
          throwOnError,
          ...katexOptions,
        })
        renderedAny = true
      } catch (error) {
        if (throwOnError) throw error
        span.textContent = segment.display ? `$$${segment.value}$$` : `$${segment.value}$`
      }
      fragment.appendChild(span)
    }

    if (renderedAny) node.parentNode?.replaceChild(fragment, node)
  }
}

/**
 * KaTeX math plugin. Math is rendered lazily on the main thread from mounted
 * blocks (`ctx.whenVisible`), so it works with the Web Worker engine and
 * blocks outside the viewport never trigger a KaTeX import.
 *
 * Consumers should import KaTeX's stylesheet once:
 * `import 'katex/dist/katex.min.css'`.
 */
export function mathPlugin(options: MathPluginOptions = {}): MarkeditPlugin {
  return {
    name: '@markedits/plugin-math',
    onBlockMount(el, block, context) {
      if (!block.source.includes('$') && !el.textContent?.includes('$')) return
      context.whenVisible(async () => {
        if (!hasMathInElement(el)) return
        try {
          await renderMathInElement(el, options)
        } catch (error) {
          console.warn('[markedit] math rendering failed', error)
        }
      })
    },
  }
}

export const createMathPlugin = mathPlugin
