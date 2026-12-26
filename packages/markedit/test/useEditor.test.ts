import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, type EffectScope } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { EditorView } from '@codemirror/view'
import { useEditor, type UseEditorOptions, type UseEditorReturn } from '../src/composables/useEditor'
import { useMarkeditStore } from '../src/stores/editor'
import type { DocumentEdit, MarkeditPlugin } from '../src/types'

let scope: EffectScope
let focusSpy: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  setActivePinia(createPinia())
  focusSpy = vi.spyOn(EditorView.prototype, 'focus').mockImplementation(() => {})
  scope = effectScope()
})

afterEach(() => {
  scope.stop()
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

async function mountEditor(options: UseEditorOptions = {}): Promise<{
  editor: UseEditorReturn
  host: HTMLElement
}> {
  let editor!: UseEditorReturn
  scope.run(() => {
    editor = useEditor(options)
  })
  const host = document.createElement('div')
  document.body.appendChild(host)
  editor.container.value = host
  await nextTick()
  await nextTick()
  return { editor, host }
}

describe('useEditor', () => {
  it('mounts a CodeMirror view into the bound container and seeds the store', async () => {
    const store = useMarkeditStore()
    const plugin: MarkeditPlugin = {
      name: 'test-plugin',
      editorExtensions: vi.fn(() => []),
    }
    const { editor, host } = await mountEditor({
      initialValue: '# Hello',
      placeholder: 'Write…',
      plugins: [plugin],
    })

    expect(editor.view.value).toBeInstanceOf(EditorView)
    expect(editor.isReady.value).toBe(true)
    expect(editor.getView()).toBe(editor.view.value)
    expect(editor.view.value?.dom.parentElement).toBe(host)
    expect(editor.getValue()).toBe('# Hello')
    expect(store.editorReady).toBe(true)
    expect(store.markdown).toBe('# Hello')
    expect(plugin.editorExtensions).toHaveBeenCalledOnce()
  })

  it('keeps the store, onChange and onEdit in sync with user edits', async () => {
    const store = useMarkeditStore()
    store.setMarkdown('hey')
    const onChange = vi.fn()
    const onEdit = vi.fn<(edit: DocumentEdit, meta: { external: boolean }) => void>()
    const { editor } = await mountEditor({ onChange, onEdit })
    const view = editor.view.value!

    view.dispatch({ changes: { from: 0, to: 0, insert: 'Say ' } })
    expect(view.state.doc.toString()).toBe('Say hey')
    expect(store.markdown).toBe('Say hey')
    expect(onChange).toHaveBeenLastCalledWith('Say hey')
    expect(onEdit).toHaveBeenLastCalledWith({ from: 0, to: 0, insert: 'Say ' }, { external: false })

    // Disjoint changes are merged into one replacement relative to the old doc.
    view.dispatch({
      changes: [
        { from: 0, to: 0, insert: 'A' },
        { from: 7, to: 7, insert: 'B' },
      ],
    })
    expect(view.state.doc.toString()).toBe('ASay heyB')
    expect(store.markdown).toBe('ASay heyB')
    expect(onEdit).toHaveBeenLastCalledWith({ from: 0, to: 7, insert: 'ASay heyB' }, { external: false })

    await nextTick()
    expect(store.charCount).toBe(view.state.doc.length)
  })

  it('mirrors external store changes into the view without echoing onEdit as user input', async () => {
    const store = useMarkeditStore()
    store.setMarkdown('abcdef')
    const onChange = vi.fn()
    const onEdit = vi.fn<(edit: DocumentEdit, meta: { external: boolean }) => void>()
    const { editor } = await mountEditor({ onChange, onEdit })
    const view = editor.view.value!

    view.dispatch({ selection: { anchor: 4, head: 6 } })
    store.setMarkdown('xy')
    await nextTick()

    expect(view.state.doc.toString()).toBe('xy')
    expect(view.state.selection.main.anchor).toBe(2)
    expect(view.state.selection.main.head).toBe(2)
    expect(onEdit).toHaveBeenCalledWith({ from: 0, to: 6, insert: 'xy' }, { external: true })
    expect(onChange).not.toHaveBeenCalled()

    // Setting the same value again does not dispatch a redundant transaction.
    store.setMarkdown('xy')
    await nextTick()
    expect(view.state.doc.toString()).toBe('xy')
  })

  it('supports setValue, getValue, insertText, focus and destroy', async () => {
    const store = useMarkeditStore()
    store.setMarkdown('base')
    const { editor } = await mountEditor()
    const view = editor.view.value!

    editor.setValue('replaced')
    expect(store.markdown).toBe('replaced')
    expect(view.state.doc.toString()).toBe('replaced')
    expect(editor.getValue()).toBe('replaced')

    view.dispatch({ selection: { anchor: 8 } })
    editor.insertText('!')
    expect(view.state.doc.toString()).toBe('replaced!')
    expect(store.markdown).toBe('replaced!')
    expect(editor.getValue()).toBe('replaced!')
    expect(focusSpy).toHaveBeenCalled()
    editor.focus()

    editor.destroy()
    expect(editor.view.value).toBeNull()
    expect(editor.isReady.value).toBe(false)
    expect(store.editorReady).toBe(false)
    // After destroy the store remains the source of truth.
    expect(editor.getValue()).toBe('replaced!')
    expect(() => editor.insertText('ignored')).not.toThrow()
    editor.focus()
  })

  it('remounts when the container changes and cleans up on scope disposal', async () => {
    const store = useMarkeditStore()
    store.setMarkdown('hello')
    const { editor, host } = await mountEditor()
    const firstView = editor.view.value!

    const secondHost = document.createElement('div')
    document.body.appendChild(secondHost)
    editor.container.value = secondHost
    await nextTick()
    await nextTick()

    expect(editor.view.value).not.toBe(firstView)
    expect(editor.view.value?.dom.parentElement).toBe(secondHost)
    expect(host.childElementCount).toBe(0)
    const secondView = editor.view.value!

    editor.container.value = null
    await nextTick()
    await nextTick()
    expect(editor.view.value).toBeNull()
    expect(editor.isReady.value).toBe(false)

    editor.container.value = secondHost
    await nextTick()
    await nextTick()
    expect(editor.view.value).not.toBe(secondView)

    const mounted = editor.view.value!
    scope.stop()
    expect(editor.view.value).toBeNull()
    expect(store.editorReady).toBe(false)
    expect(mounted).toBeInstanceOf(EditorView)
  })

  it('honours readOnly and skips external dispatch when nothing changed', async () => {
    const store = useMarkeditStore()
    store.setMarkdown('locked')
    const { editor } = await mountEditor({ readOnly: true })
    expect(editor.view.value?.state.readOnly).toBe(true)

    // External sync with identical text is skipped.
    store.setMarkdown('locked')
    await nextTick()
    expect(editor.getValue()).toBe('locked')
  })
})
