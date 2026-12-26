import { fromHighlighter } from '@shikijs/markdown-it/core'
import { fromAsyncCodeToHtml } from '@shikijs/markdown-it/async'
import type { MarkdownItAsync } from 'markdown-it-async'
import type { LanguageRegistration } from 'shiki'
import type { HighlighterCore, HighlighterGeneric } from 'shiki/core'
import type { MarkeditPlugin, PreviewBlock } from '@markedits/markedit'

export interface HighlightPluginOptions {
  /** Skip highlighting sources longer than this many characters. */
  maxLength?: number
  /** Language used when a code block has no language class (empty = skip). */
  defaultLanguage?: string
  /** Languages to preload once the highlighter initializes. */
  preload?: string[]
}

export const HIGHLIGHT_THEME_LIGHT = 'vitesse-light'
export const HIGHLIGHT_THEME_DARK = 'vitesse-dark'

type LanguageLoader = () => Promise<{ default: LanguageRegistration[] }>

/** Common fence aliases mapped to Shiki canonical language ids. */
const languageAliases: Record<string, string> = {
  ts: 'typescript',
  typescript: 'typescript',
  tsx: 'tsx',
  js: 'javascript',
  javascript: 'javascript',
  jsx: 'jsx',
  json: 'json',
  html: 'html',
  xml: 'xml',
  css: 'css',
  scss: 'scss',
  vue: 'vue',
  md: 'markdown',
  markdown: 'markdown',
  bash: 'shellscript',
  sh: 'shellscript',
  shell: 'shellscript',
  shellscript: 'shellscript',
  zsh: 'shellscript',
  python: 'python',
  py: 'python',
  go: 'go',
  rust: 'rust',
  rs: 'rust',
  java: 'java',
  kotlin: 'kotlin',
  c: 'c',
  cpp: 'cpp',
  csharp: 'csharp',
  cs: 'csharp',
  php: 'php',
  ruby: 'ruby',
  yaml: 'yaml',
  yml: 'yaml',
  toml: 'toml',
  sql: 'sql',
  diff: 'diff',
  dockerfile: 'dockerfile',
  graphql: 'graphql',
}

const languageLoaders: Record<string, LanguageLoader> = {
  typescript: () => import('@shikijs/langs/typescript'),
  tsx: () => import('@shikijs/langs/tsx'),
  javascript: () => import('@shikijs/langs/javascript'),
  jsx: () => import('@shikijs/langs/jsx'),
  json: () => import('@shikijs/langs/json'),
  html: () => import('@shikijs/langs/html'),
  xml: () => import('@shikijs/langs/xml'),
  css: () => import('@shikijs/langs/css'),
  scss: () => import('@shikijs/langs/scss'),
  vue: () => import('@shikijs/langs/vue'),
  markdown: () => import('@shikijs/langs/markdown'),
  shellscript: () => import('@shikijs/langs/shellscript'),
  python: () => import('@shikijs/langs/python'),
  go: () => import('@shikijs/langs/go'),
  rust: () => import('@shikijs/langs/rust'),
  java: () => import('@shikijs/langs/java'),
  kotlin: () => import('@shikijs/langs/kotlin'),
  c: () => import('@shikijs/langs/c'),
  cpp: () => import('@shikijs/langs/cpp'),
  csharp: () => import('@shikijs/langs/csharp'),
  php: () => import('@shikijs/langs/php'),
  ruby: () => import('@shikijs/langs/ruby'),
  yaml: () => import('@shikijs/langs/yaml'),
  toml: () => import('@shikijs/langs/toml'),
  sql: () => import('@shikijs/langs/sql'),
  diff: () => import('@shikijs/langs/diff'),
  dockerfile: () => import('@shikijs/langs/dockerfile'),
  graphql: () => import('@shikijs/langs/graphql'),
}

/** Resolves a fence info string (e.g. `ts`) to a Shiki language id. */
export function resolveLanguage(input: string | undefined | null): string | undefined {
  if (!input) return undefined
  const normalized = input.trim().toLowerCase()
  if (!normalized) return undefined
  if (normalized === 'text' || normalized === 'txt' || normalized === 'plain') return 'text'
  return languageAliases[normalized] ?? (languageLoaders[normalized] ? normalized : undefined)
}

/** Extracts the language from a markdown-it code element class list. */
export function parseLanguageFromClassName(className: string): string | undefined {
  const match = /(?:^|\s)language-([\w+-]+)/.exec(className)
  return match ? resolveLanguage(match[1]) : undefined
}

let styleInjected = false
const STYLE_ID = 'markedit-shiki-styles'

/** Injects the dual-theme CSS variables stylesheet once per document. */
export function injectHighlightStyles(): void {
  if (styleInjected || typeof document === 'undefined') return
  if (document.getElementById(STYLE_ID)) {
    styleInjected = true
    return
  }
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = `
.shiki { color: var(--shiki-light); background-color: var(--shiki-light-bg, var(--mk-code-bg)); }
.shiki span { color: var(--shiki-light); }
[data-markedit-theme='dark'] .shiki { color: var(--shiki-dark); background-color: var(--shiki-dark-bg, var(--mk-code-bg)); }
[data-markedit-theme='dark'] .shiki span { color: var(--shiki-dark); }
`
  document.head.appendChild(style)
  styleInjected = true
}

let highlighterPromise: Promise<HighlighterCore> | null = null
const loadedLanguages = new Set<string>()
const pendingLanguages = new Map<string, Promise<void>>()

async function getHighlighter(): Promise<HighlighterCore> {
  if (!highlighterPromise) {
    highlighterPromise = (async () => {
      const [{ createHighlighterCore }, { createJavaScriptRegexEngine }, light, dark] = await Promise.all([
        import('shiki/core'),
        import('shiki/engine/javascript'),
        import('@shikijs/themes/vitesse-light'),
        import('@shikijs/themes/vitesse-dark'),
      ])
      const highlighter = await createHighlighterCore({
        themes: [light.default, dark.default],
        langs: [],
        engine: createJavaScriptRegexEngine(),
      })
      injectHighlightStyles()
      return highlighter
    })()
  }
  return highlighterPromise
}

async function ensureLanguage(highlighter: HighlighterCore, lang: string): Promise<boolean> {
  if (lang === 'text' || loadedLanguages.has(lang)) return true
  const loader = languageLoaders[lang]
  if (!loader) return false
  if (highlighter.getLoadedLanguages().includes(lang)) {
    loadedLanguages.add(lang)
    return true
  }
  let pending = pendingLanguages.get(lang)
  if (!pending) {
    pending = loader()
      .then((mod) => highlighter.loadLanguage(mod.default))
      .then(() => {
        loadedLanguages.add(lang)
      })
    pendingLanguages.set(lang, pending)
  }
  try {
    await pending
    return true
  } catch {
    return false
  }
}

/**
 * Highlights a code string to HTML using Shiki with the built-in
 * `vitesse-light` / `vitesse-dark` dual themes. The highlighter and language
 * grammars are loaded on demand.
 */
export async function highlightToHtml(code: string, language = 'text'): Promise<string> {
  const highlighter = await getHighlighter()
  let resolved = resolveLanguage(language)
  if (!resolved || (resolved !== 'text' && !languageLoaders[resolved])) resolved = 'text'
  if (resolved !== 'text') {
    const ok = await ensureLanguage(highlighter, resolved)
    if (!ok) resolved = 'text'
  }
  return highlighter.codeToHtml(code, {
    lang: resolved,
    themes: { light: HIGHLIGHT_THEME_LIGHT, dark: HIGHLIGHT_THEME_DARK },
    defaultColor: false,
  })
}

function replaceCodeBlock(pre: Element, html: string): void {
  const wrapper = document.createElement('div')
  wrapper.innerHTML = html
  const next = wrapper.firstElementChild
  if (!next) return
  next.setAttribute('data-highlighted', 'true')
  pre.replaceWith(next)
}

function highlightMountedCode(
  root: HTMLElement,
  options: HighlightPluginOptions,
  block: PreviewBlock,
  context: Parameters<NonNullable<MarkeditPlugin['onBlockMount']>>[2],
): void {
  const pres = root.querySelectorAll<HTMLPreElement>('pre')
  if (pres.length === 0) return
  injectHighlightStyles()

  for (const pre of pres) {
    if (pre.dataset.highlightPending === 'true' || pre.dataset.highlighted === 'true') continue
    const codeEl = pre.querySelector('code')
    if (!codeEl) continue
    const detected = parseLanguageFromClassName(codeEl.className)
    if (detected === 'mermaid') continue
    const language = detected ?? resolveLanguage(options.defaultLanguage)
    if (!language) continue
    const source = codeEl.textContent ?? ''
    if (source.length === 0) continue
    if (source.length > (options.maxLength ?? 100_000)) continue

    pre.dataset.highlightPending = 'true'
    context.whenVisible(async () => {
      try {
        const html = await highlightToHtml(source, language)
        if (!pre.isConnected) return
        replaceCodeBlock(pre, html)
      } catch (error) {
        delete pre.dataset.highlightPending
        console.warn(`[markedit] highlight failed for ${block.startLine}:${block.endLine}`, error)
      }
    })
  }
}

/**
 * Recommended highlight plugin: Worker-safe and lazy.
 *
 * Shiki and language grammars are dynamically imported only when a code block
 * scrolls into the viewport (`ctx.whenVisible`), and blocks outside the
 * viewport are never highlighted ahead of time. Dual-theme output switches
 * instantly when the markedit theme changes.
 */
export function highlightPlugin(options: HighlightPluginOptions = {}): MarkeditPlugin {
  return {
    name: '@markedits/plugin-highlight',
    onBlockMount(el, block, context) {
      highlightMountedCode(el, options, block, context)
    },
  }
}

export interface MarkdownItHighlightOptions {
  themes?: { light?: string; dark?: string }
}

/**
 * Low-level `@shikijs/markdown-it` integration using `fromHighlighter`.
 * Useful when rendering Markdown on the server or when full HTML must already
 * contain highlighted code. Requires an initialized `HighlighterCore` and
 * switches the preview to the main-thread engine (via `setupMarkdownIt`).
 */
export function createMarkdownItHighlightPlugin(
  highlighter: HighlighterCore | HighlighterGeneric<any, any>,
  options: MarkdownItHighlightOptions = {},
): MarkeditPlugin {
  injectHighlightStyles()
  return {
    name: '@markedits/plugin-highlight/markdown-it',
    setupMarkdownIt(md) {
      fromHighlighter(highlighter as HighlighterGeneric<any, any>, {
        themes: {
          light: options.themes?.light ?? HIGHLIGHT_THEME_LIGHT,
          dark: options.themes?.dark ?? HIGHLIGHT_THEME_DARK,
        },
        defaultColor: false,
      })(md as never)
    },
  }
}

/**
 * Async variant for `markdown-it-async` instances: resolves the highlighter
 * once and installs Shiki through `fromAsyncCodeToHtml`.
 */
export async function setupMarkdownItAsyncHighlight(
  md: MarkdownItAsync,
  options: MarkdownItHighlightOptions = {},
): Promise<void> {
  const highlighter = await getHighlighter()
  await fromAsyncCodeToHtml(
    (code, shikiOptions) => Promise.resolve(highlighter.codeToHtml(code, shikiOptions)),
    {
      themes: {
        light: options.themes?.light ?? HIGHLIGHT_THEME_LIGHT,
        dark: options.themes?.dark ?? HIGHLIGHT_THEME_DARK,
      },
      defaultColor: false,
    },
  )(md as never)
}

export { getHighlighter }
