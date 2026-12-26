import { autocompletion, closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { bracketMatching, HighlightStyle, indentOnInput, syntaxHighlighting } from '@codemirror/language'
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search'
import { EditorState, type Extension } from '@codemirror/state'
import {
  drawSelection,
  dropCursor,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  placeholder as cmPlaceholder,
  rectangularSelection,
} from '@codemirror/view'
import { tags as t } from '@lezer/highlight'
import type { MarkeditPlugin } from '../types'

const markeditBaseTheme = EditorView.theme({
  '&': {
    height: '100%',
    backgroundColor: 'var(--mk-editor-bg)',
    color: 'var(--mk-editor-fg)',
    fontSize: '14px',
  },
  '&.cm-focused': {
    outline: 'none',
  },
  '.cm-scroller': {
    fontFamily: 'var(--mk-font-mono)',
    lineHeight: '1.7',
    overflow: 'auto',
  },
  '.cm-content': {
    padding: '16px 0',
    caretColor: 'var(--mk-accent)',
  },
  '.cm-line': {
    padding: '0 16px',
  },
  '.cm-gutters': {
    backgroundColor: 'var(--mk-editor-gutter-bg)',
    color: 'var(--mk-editor-gutter-fg)',
    border: 'none',
    paddingLeft: '8px',
    userSelect: 'none',
  },
  '.cm-activeLine': {
    backgroundColor: 'var(--mk-editor-active-line)',
  },
  '.cm-activeLineGutter': {
    backgroundColor: 'var(--mk-editor-active-line)',
    color: 'var(--mk-editor-fg)',
  },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': {
    backgroundColor: 'var(--mk-editor-selection)',
  },
  '.cm-cursor, .cm-dropCursor': {
    borderLeftColor: 'var(--mk-accent)',
    borderLeftWidth: '2px',
  },
  '.cm-placeholder': {
    color: 'var(--mk-muted)',
  },
  '.cm-matchingBracket': {
    backgroundColor: 'var(--mk-editor-matching-bracket)',
    outline: 'none',
  },
  '.cm-selectionMatch': {
    backgroundColor: 'var(--mk-editor-selection-match)',
  },
  '.cm-tooltip': {
    backgroundColor: 'var(--mk-surface)',
    border: '1px solid var(--mk-border)',
    color: 'var(--mk-fg)',
    borderRadius: '8px',
    boxShadow: 'var(--mk-shadow)',
  },
})

const markdownHighlightStyle = HighlightStyle.define([
  { tag: t.heading1, color: 'var(--mk-syntax-heading)', fontWeight: '700' },
  { tag: t.heading2, color: 'var(--mk-syntax-heading)', fontWeight: '700' },
  { tag: t.heading3, color: 'var(--mk-syntax-heading)', fontWeight: '600' },
  { tag: [t.heading4, t.heading5, t.heading6], color: 'var(--mk-syntax-heading)', fontWeight: '600' },
  { tag: t.strong, fontWeight: '700' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.strikethrough, textDecoration: 'line-through', color: 'var(--mk-muted)' },
  { tag: [t.link, t.url], color: 'var(--mk-link)' },
  { tag: t.monospace, fontFamily: 'var(--mk-font-mono)', color: 'var(--mk-syntax-code)' },
  { tag: t.quote, color: 'var(--mk-quote-fg)', fontStyle: 'italic' },
  { tag: t.list, color: 'var(--mk-syntax-list)' },
  { tag: [t.meta, t.processingInstruction], color: 'var(--mk-syntax-meta)' },
  { tag: [t.contentSeparator, t.escape], color: 'var(--mk-syntax-meta)' },
])

export interface EditorSetupOptions {
  placeholder?: string
  plugins?: MarkeditPlugin[]
  readOnly?: boolean
  extraExtensions?: Extension[]
}

/** Builds the CodeMirror 6 extension list shared by the editor pane. */
export function createEditorExtensions(options: EditorSetupOptions = {}): Extension[] {
  const extensions: Extension[] = [
    lineNumbers(),
    highlightActiveLineGutter(),
    history(),
    drawSelection(),
    dropCursor(),
    EditorState.allowMultipleSelections.of(true),
    indentOnInput(),
    bracketMatching(),
    closeBrackets(),
    autocompletion(),
    rectangularSelection(),
    highlightActiveLine(),
    highlightSelectionMatches(),
    markdown({ base: markdownLanguage }),
    syntaxHighlighting(markdownHighlightStyle, { fallback: true }),
    markeditBaseTheme,
    EditorView.lineWrapping,
    keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...searchKeymap, ...historyKeymap, indentWithTab]),
    EditorView.contentAttributes.of({
      'aria-label': 'Markdown editor',
      autocapitalize: 'off',
      autocomplete: 'off',
      spellcheck: 'false',
    }),
  ]

  if (options.placeholder) extensions.push(cmPlaceholder(options.placeholder))
  if (options.readOnly) extensions.push(EditorState.readOnly.of(true))

  for (const plugin of options.plugins ?? []) {
    const contributed = plugin.editorExtensions?.()
    if (!contributed) continue
    if (Array.isArray(contributed)) extensions.push(...contributed)
    else extensions.push(contributed)
  }

  if (options.extraExtensions) extensions.push(...options.extraExtensions)

  return extensions
}
