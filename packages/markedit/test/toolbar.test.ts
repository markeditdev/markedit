import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, shallowRef, type EffectScope } from 'vue'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import {
  detectActiveActions,
  formatShortcut,
  useToolbar,
  type ToolbarActionId,
} from '../src/composables/useToolbar'
import type { UseEditorReturn } from '../src/composables/useEditor'

const views: EditorView[] = []
let scope: EffectScope

function createView(doc: string, anchor = 0, head = anchor): EditorView {
  const state = EditorState.create({ doc, selection: { anchor, head } })
  const view = new EditorView({ state, parent: document.body })
  vi.spyOn(view, 'focus').mockImplementation(() => {})
  views.push(view)
  return view
}

function activeFor(doc: string, anchor = 0, head = anchor): Set<ToolbarActionId> {
  const state = EditorState.create({ doc, selection: { anchor, head } })
  return detectActiveActions(state)
}

beforeEach(() => {
  scope = effectScope()
})

afterEach(() => {
  scope.stop()
  for (const view of views.splice(0)) view.destroy()
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

describe('useToolbar helpers', () => {
  it('formats shortcuts with the platform modifier', () => {
    const formatted = formatShortcut('Mod+B')
    expect(formatted).not.toContain('Mod')
    expect(formatted.endsWith('+B')).toBe(true)
    expect(formatShortcut('Mod+Shift+X')).toBe(formatShortcut('Mod') + '+Shift+X')
  })

  it('detects block-level active actions', () => {
    expect(activeFor('# Title').has('heading1')).toBe(true)
    expect(activeFor('  ## Sub').has('heading2')).toBe(true)
    expect(activeFor('### Deep').has('heading3')).toBe(true)
    expect(activeFor('#### Deeper').size).toBe(0)

    expect(activeFor('> quote').has('quote')).toBe(true)
    expect(activeFor('- item').has('bulletList')).toBe(true)
    expect(activeFor('* item').has('bulletList')).toBe(true)
    expect(activeFor('+ item').has('bulletList')).toBe(true)
    expect(activeFor('1. first').has('orderedList')).toBe(true)
    expect(activeFor('12) twelfth').has('orderedList')).toBe(true)
    expect(activeFor('```ts').has('codeBlock')).toBe(true)
    expect(activeFor('~~~').has('codeBlock')).toBe(true)
    expect(activeFor('plain text').size).toBe(0)
  })

  it('detects inline formatting around the selection', () => {
    // **bold**
    expect(activeFor('**bold**', 4).has('bold')).toBe(true)
    expect(activeFor('__bold__', 4).has('bold')).toBe(true)
    // *italic* / _italic_
    expect(activeFor('*italic*', 3)).toEqual(new Set(['italic']))
    expect(activeFor('_italic_', 3)).toEqual(new Set(['italic']))
    // ~~strike~~
    expect(activeFor('~~gone~~', 4)).toEqual(new Set(['strikethrough']))
    // `code`
    expect(activeFor('`code`', 3)).toEqual(new Set(['inlineCode']))
    // Cursor outside markers does not activate inline actions.
    expect(activeFor('**bold** plain', 11).size).toBe(0)
  })
})

describe('useToolbar', () => {
  it('exposes the declarative action list and groups', () => {
    const editor = { view: shallowRef<EditorView | null>(null) } as unknown as UseEditorReturn
    let toolbar!: ReturnType<typeof useToolbar>
    scope.run(() => {
      toolbar = useToolbar(editor)
    })

    expect(toolbar.actions.length).toBe(15)
    expect(toolbar.actions.find((action) => action.id === 'bold')?.shortcut).toBe('Mod+B')
    expect(toolbar.actions.find((action) => action.id === 'bold')?.title).toContain('Bold (')
    expect(toolbar.actions.find((action) => action.id === 'heading1')?.title).toBe('Heading 1')
    expect(toolbar.groups.map((group) => group.name)).toEqual(['heading', 'inline', 'block', 'insert'])
    expect(toolbar.groups.find((group) => group.name === 'heading')?.actions).toHaveLength(3)
    expect(toolbar.execute('bold')).toBe(false)
    expect(toolbar.active.value.size).toBe(0)
  })

  it('refreshes active actions as the view state changes and clears when detached', async () => {
    const viewRef = shallowRef<EditorView | null>(null)
    const editor = { view: viewRef } as unknown as UseEditorReturn
    let toolbar!: ReturnType<typeof useToolbar>
    scope.run(() => {
      toolbar = useToolbar(editor)
    })
    await nextTick()
    expect(toolbar.active.value.size).toBe(0)

    const view = createView('# Heading\n\n**bold** text')
    viewRef.value = view
    await nextTick()
    expect(toolbar.active.value.has('heading1')).toBe(true)

    view.dispatch({ selection: { anchor: 15 } })
    expect(toolbar.active.value.has('heading1')).toBe(false)

    viewRef.value = null
    await nextTick()
    expect(toolbar.active.value.size).toBe(0)
  })

  it('executes every formatting action and reports unknown ids', () => {
    const view = createView('Title')
    const viewRef = shallowRef<EditorView | null>(view)
    const editor = { view: viewRef } as unknown as UseEditorReturn
    let toolbar!: ReturnType<typeof useToolbar>
    scope.run(() => {
      toolbar = useToolbar(editor)
    })

    const run = (id: string): string => {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: 'text' } })
      view.dispatch({ selection: { anchor: 0, head: 4 } })
      expect(toolbar.execute(id)).toBe(true)
      return view.state.doc.toString()
    }

    expect(run('heading1')).toBe('# text')
    expect(run('heading2')).toBe('## text')
    expect(run('heading3')).toBe('### text')
    expect(run('bold')).toBe('**text**')
    expect(run('italic')).toBe('*text*')
    expect(run('strikethrough')).toBe('~~text~~')
    expect(run('inlineCode')).toBe('`text`')
    expect(run('quote')).toBe('> text')
    expect(run('bulletList')).toBe('- text')
    expect(run('orderedList')).toBe('1. text')
    expect(run('codeBlock')).toBe('```\ntext\n```')
    expect(run('link')).toBe('[text](https://)')
    expect(run('image')).toBe('![text](https://)')
    expect(run('table')).toContain('| Column 1 | Column 2 | Column 3 |')
    expect(run('horizontalRule')).toBe('---')

    const before = view.state.doc.toString()
    expect(toolbar.execute('does-not-exist')).toBe(false)
    expect(view.state.doc.toString()).toBe(before)
  })

  it('updates active state after executing bold on a selection', () => {
    const view = createView('word')
    const viewRef = shallowRef<EditorView | null>(view)
    const editor = { view: viewRef } as unknown as UseEditorReturn
    let toolbar!: ReturnType<typeof useToolbar>
    scope.run(() => {
      toolbar = useToolbar(editor)
    })
    view.dispatch({ selection: { anchor: 0, head: 4 } })
    expect(toolbar.execute('bold')).toBe(true)
    expect(view.state.doc.toString()).toBe('**word**')
    expect(toolbar.active.value.has('bold')).toBe(true)
  })
})
