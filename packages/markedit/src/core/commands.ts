import type { EditorView } from '@codemirror/view'

interface LineInfo {
  number: number
  from: number
  to: number
  text: string
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Lines touched by the current selection. A selection ending at column 0 of
 * the next line does not include that next line. */
function selectedLines(view: EditorView): LineInfo[] {
  const { from, to } = view.state.selection.main
  const startLine = view.state.doc.lineAt(from)
  const endLine = view.state.doc.lineAt(to)
  const endNumber = endLine.number > startLine.number && to === endLine.from ? endLine.number - 1 : endLine.number

  const lines: LineInfo[] = []
  for (let number = startLine.number; number <= endNumber; number += 1) {
    const line = view.state.doc.line(number)
    lines.push({ number, from: line.from, to: line.to, text: line.text })
  }
  return lines
}

/** Wrap (or unwrap) the current selection with `left` / `right` markers. */
export function wrapSelection(view: EditorView, left: string, right: string, placeholder: string): void {
  const { state } = view
  const { from, to } = state.selection.main
  const selected = state.sliceDoc(from, to)

  const wrappedBefore = state.sliceDoc(Math.max(0, from - left.length), from) === left
  const wrappedAfter = state.sliceDoc(to, Math.min(state.doc.length, to + right.length)) === right

  if (selected && wrappedBefore && wrappedAfter) {
    view.dispatch({
      changes: [
        { from: from - left.length, to: from, insert: '' },
        { from: to, to: to + right.length, insert: '' },
      ],
      selection: { anchor: from - left.length, head: to - left.length },
      scrollIntoView: true,
    })
    view.focus()
    return
  }

  const inner = selected || placeholder
  view.dispatch({
    changes: { from, to, insert: left + inner + right },
    selection: { anchor: from + left.length, head: from + left.length + inner.length },
    scrollIntoView: true,
  })
  view.focus()
}

/** Toggle a line prefix (e.g. `> ` or `- `) across the selected lines. */
export function toggleLinePrefix(view: EditorView, prefix: string, pattern?: RegExp): void {
  const re = pattern ?? new RegExp(`^${escapeRegExp(prefix)}`)
  const lines = selectedLines(view)
  const allHave = lines.every((line) => re.test(line.text))

  const changes = lines.map((line) => {
    const next = allHave ? line.text.replace(re, '') : re.test(line.text) ? line.text : prefix + line.text
    return { from: line.from, to: line.to, insert: next }
  })
  view.dispatch({ changes, scrollIntoView: true })
  view.focus()
}

/** Toggle `#` .. `###### ` on the selected lines, replacing any existing heading level. */
export function toggleHeading(view: EditorView, level: number): void {
  const marker = `${'#'.repeat(level)} `
  const lines = selectedLines(view)
  const allHave = lines.every((line) => line.text.startsWith(marker))

  const changes = lines.map((line) => {
    const stripped = line.text.replace(/^#{1,6}\s+/, '')
    return { from: line.from, to: line.to, insert: allHave ? stripped : marker + stripped }
  })
  view.dispatch({ changes, scrollIntoView: true })
  view.focus()
}

/** Toggle `1. `, `2. ` … numbering across the selected lines. */
export function toggleOrderedList(view: EditorView): void {
  const re = /^\d+\.\s+/
  const lines = selectedLines(view)
  const allHave = lines.every((line) => re.test(line.text))

  const changes = lines.map((line, index) => {
    let next: string
    if (allHave) next = line.text.replace(re, '')
    else if (re.test(line.text)) next = line.text.replace(re, `${index + 1}. `)
    else next = `${index + 1}. ${line.text}`
    return { from: line.from, to: line.to, insert: next }
  })
  view.dispatch({ changes, scrollIntoView: true })
  view.focus()
}

export interface InsertBlockOptions {
  /** Cursor offset inside the inserted block (defaults to the end). */
  cursorOffset?: number
  /** Selection range relative to the inserted block. Takes precedence over `cursorOffset`. */
  select?: [number, number]
}

/** Insert a block-level snippet on its own paragraph, adding blank lines as needed. */
export function insertBlock(view: EditorView, block: string, options: InsertBlockOptions = {}): void {
  const { state } = view
  const { from, to } = state.selection.main
  const before = state.sliceDoc(Math.max(0, from - 2), from)
  const after = state.sliceDoc(to, Math.min(state.doc.length, to + 2))

  let lead = ''
  if (from > 0) {
    if (before.endsWith('\n\n')) lead = ''
    else if (before.endsWith('\n')) lead = '\n'
    else lead = '\n\n'
  }

  let trail = ''
  if (to < state.doc.length) {
    if (after.startsWith('\n\n')) trail = ''
    else if (after.startsWith('\n')) trail = '\n'
    else trail = '\n\n'
  }

  const insert = lead + block + trail
  const blockStart = from + lead.length
  const cursor = blockStart + (options.cursorOffset ?? block.length)
  const selection = options.select
    ? { anchor: blockStart + options.select[0], head: blockStart + options.select[1] }
    : { anchor: cursor, head: cursor }

  view.dispatch({ changes: { from, to, insert }, selection, scrollIntoView: true })
  view.focus()
}

/** Wrap the selection in a fenced code block, or insert an empty one at the cursor. */
export function toggleCodeBlock(view: EditorView): void {
  const { state } = view
  const { from, to } = state.selection.main
  const selected = state.sliceDoc(from, to)

  if (!selected) {
    insertBlock(view, '```\n\n```', { cursorOffset: 4 })
    return
  }

  const insert = `\`\`\`\n${selected}\n\`\`\``
  const bodyStart = from + 4
  view.dispatch({
    changes: { from, to, insert },
    selection: { anchor: bodyStart, head: bodyStart + selected.length },
    scrollIntoView: true,
  })
  view.focus()
}

/** Insert `[text](url)` or `![alt](url)` and select the URL placeholder. */
export function insertLink(view: EditorView, kind: 'link' | 'image' = 'link'): void {
  const { state } = view
  const { from, to } = state.selection.main
  const selected = state.sliceDoc(from, to)
  const prefix = kind === 'image' ? '![' : '['
  const label = selected || (kind === 'image' ? 'alt text' : 'link text')
  const url = 'https://'
  const insert = `${prefix}${label}](${url})`
  const urlStart = from + prefix.length + label.length + 2

  view.dispatch({
    changes: { from, to, insert },
    selection: { anchor: urlStart, head: urlStart + url.length },
    scrollIntoView: true,
  })
  view.focus()
}

const TABLE_SNIPPET = [
  '| Column 1 | Column 2 | Column 3 |',
  '| --- | --- | --- |',
  '| Cell | Cell | Cell |',
  '| Cell | Cell | Cell |',
].join('\n')

export function insertTable(view: EditorView): void {
  insertBlock(view, TABLE_SNIPPET, { select: [2, 10] })
}

export function insertHorizontalRule(view: EditorView): void {
  insertBlock(view, '---')
}
