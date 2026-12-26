import { afterEach, describe, expect, it, vi } from 'vitest'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import {
  insertBlock,
  insertHorizontalRule,
  insertLink,
  insertTable,
  toggleCodeBlock,
  toggleHeading,
  toggleLinePrefix,
  toggleOrderedList,
  wrapSelection,
} from '../src/core/commands'

const views: EditorView[] = []

function createView(doc: string, anchor = 0, head = anchor): EditorView {
  const state = EditorState.create({ doc, selection: { anchor, head } })
  const view = new EditorView({ state, parent: document.body })
  // happy-dom dispatches `selectionchange` synchronously; focusing the view
  // makes CodeMirror re-enter its own update loop. State assertions don't need focus.
  vi.spyOn(view, 'focus').mockImplementation(() => {})
  views.push(view)
  return view
}

afterEach(() => {
  for (const view of views.splice(0)) {
    view.destroy()
  }
  document.body.innerHTML = ''
})

describe('formatting commands', () => {
  it('wraps and unwraps selections', () => {
    const view = createView('hello world', 0, 5)
    wrapSelection(view, '**', '**', 'bold')
    expect(view.state.doc.toString()).toBe('**hello** world')
    expect(view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to)).toBe('hello')

    // Select the wrapped text (inside the markers) and unwrap it.
    view.dispatch({ selection: { anchor: 2, head: 7 } })
    wrapSelection(view, '**', '**', 'bold')
    expect(view.state.doc.toString()).toBe('hello world')

    // Empty selection inserts the placeholder and selects it.
    view.dispatch({ selection: { anchor: view.state.doc.length } })
    wrapSelection(view, '*', '*', 'italic')
    expect(view.state.doc.toString()).toBe('hello world*italic*')
    expect(view.state.selection.main.to - view.state.selection.main.from).toBe('italic'.length)
  })

  it('toggles line prefixes across selected lines', () => {
    const view = createView('one\ntwo', 0, 7)
    toggleLinePrefix(view, '- ')
    expect(view.state.doc.toString()).toBe('- one\n- two')
    toggleLinePrefix(view, '- ', /^[-*+]\s+/)
    expect(view.state.doc.toString()).toBe('one\ntwo')

    view.dispatch({ changes: { from: 0, to: 0, insert: '> ' } })
    view.dispatch({ selection: { anchor: 0, head: 7 } })
    toggleLinePrefix(view, '> ')
    expect(view.state.doc.toString()).toBe('> one\n> two')
    view.dispatch({ selection: { anchor: 0, head: view.state.doc.length } })
    toggleLinePrefix(view, '> ')
    expect(view.state.doc.toString()).toBe('one\ntwo')
  })

  it('toggles headings and strips existing levels', () => {
    const view = createView('# Title', 0, 0)
    toggleHeading(view, 2)
    expect(view.state.doc.toString()).toBe('## Title')
    toggleHeading(view, 2)
    expect(view.state.doc.toString()).toBe('Title')
    toggleHeading(view, 3)
    expect(view.state.doc.toString()).toBe('### Title')
    toggleHeading(view, 1)
    expect(view.state.doc.toString()).toBe('# Title')
  })

  it('toggles ordered lists and renumbers existing items', () => {
    const view = createView('a\nb\nc', 0, 5)
    toggleOrderedList(view)
    expect(view.state.doc.toString()).toBe('1. a\n2. b\n3. c')
    view.dispatch({ selection: { anchor: 0, head: view.state.doc.length } })
    toggleOrderedList(view)
    expect(view.state.doc.toString()).toBe('a\nb\nc')
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: '5. a\nb' } })
    view.dispatch({ selection: { anchor: 0, head: 6 } })
    toggleOrderedList(view)
    expect(view.state.doc.toString()).toBe('1. a\n2. b')
  })

  it('inserts blocks with blank-line padding and cursor offsets', () => {
    const view = createView('abc')
    insertBlock(view, '```\n\n```', { cursorOffset: 4 })
    expect(view.state.doc.toString()).toBe('```\n\n```\n\nabc')
    expect(view.state.selection.main.anchor).toBe(4)

    const second = createView('abc', 3, 3)
    insertBlock(second, '---')
    expect(second.state.doc.toString()).toBe('abc\n\n---')
    expect(second.state.selection.main.anchor).toBe(8)

    const middle = createView('top\n\nbottom', 5, 5)
    insertHorizontalRule(middle)
    expect(middle.state.doc.toString()).toBe('top\n\n---\n\nbottom')
  })

  it('wraps a code block around a selection or inserts an empty one', () => {
    const view = createView('const a = 1', 0, 11)
    toggleCodeBlock(view)
    expect(view.state.doc.toString()).toBe('```\nconst a = 1\n```')
    expect(view.state.selection.main.from).toBe(4)
    expect(view.state.selection.main.to).toBe(15)

    const empty = createView('', 0, 0)
    toggleCodeBlock(empty)
    expect(empty.state.doc.toString()).toContain('```')
    expect(empty.state.selection.main.anchor).toBe(4)
  })

  it('inserts links and images and selects the URL', () => {
    const view = createView('docs', 0, 4)
    insertLink(view, 'link')
    expect(view.state.doc.toString()).toBe('[docs](https://)')
    expect(view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to)).toBe('https://')

    const image = createView('', 0, 0)
    insertLink(image, 'image')
    expect(image.state.doc.toString()).toBe('![alt text](https://)')
  })

  it('inserts a table snippet and selects the first header', () => {
    const view = createView('intro', 5, 5)
    insertTable(view)
    expect(view.state.doc.toString()).toContain('| Column 1 | Column 2 | Column 3 |')
    expect(view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to)).toBe('Column 1')
  })
})
