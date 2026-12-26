import { Annotation, EditorState, Transaction } from '@codemirror/state'
import { EditorView, type ViewUpdate } from '@codemirror/view'
import { getCurrentScope, onScopeDispose, ref, shallowRef, watch, type Ref, type ShallowRef } from 'vue'
import { createEditorExtensions } from '../core/editorSetup'
import { useMarkeditStore } from '../stores/editor'
import type { DocumentEdit, MarkeditPlugin } from '../types'

/** Marks transactions that mirror external/store changes back into CodeMirror. */
const externalSync = Annotation.define<boolean>()

/**
 * Reduces a ViewUpdate's change set to a single replacement expressed in the
 * document coordinates of the state before the update. Disjoint changes are
 * merged into one range; this is what the preview worker needs to apply edits
 * without transferring the whole document.
 */
function editFromUpdate(update: ViewUpdate): DocumentEdit | null {
  let firstFrom = -1
  let firstNew = -1
  let lastTo = -1
  let lastNewTo = -1
  update.changes.iterChanges((fromA, toA, fromB, toB) => {
    if (firstFrom === -1) {
      firstFrom = fromA
      firstNew = fromB
    }
    lastTo = Math.max(lastTo, toA)
    lastNewTo = Math.max(lastNewTo, toB)
  })
  if (firstFrom === -1) return null
  const insert = update.state.doc.sliceString(firstNew, lastNewTo)
  return { from: firstFrom, to: lastTo, insert }
}

export interface UseEditorOptions {
  plugins?: MarkeditPlugin[]
  placeholder?: string
  readOnly?: boolean
  /** Fallback content used when the shared store has no Markdown yet. */
  initialValue?: string
  onChange?: (value: string) => void
  /** Called for every document change (user edits and external sync updates). */
  onEdit?: (edit: DocumentEdit, meta: { external: boolean }) => void
}

export interface UseEditorReturn {
  /** Bind to the editor host element: `<div :ref="container" />`. */
  container: Ref<HTMLElement | null>
  view: ShallowRef<EditorView | null>
  isReady: Ref<boolean>
  focus: () => void
  getView: () => EditorView | null
  getValue: () => string
  setValue: (value: string) => void
  insertText: (text: string) => void
  destroy: () => void
}

/**
 * Owns the CodeMirror 6 instance and keeps it in sync with the Pinia store.
 * The view is created when `container` is bound and destroyed with the scope.
 */
export function useEditor(options: UseEditorOptions = {}): UseEditorReturn {
  const store = useMarkeditStore()
  const container = ref<HTMLElement | null>(null)
  const view = shallowRef<EditorView | null>(null)
  const isReady = ref(false)

  // Text last pushed into the store from this editor, used to skip the
  // redundant full-document comparison when the store change originated here.
  let lastEditorText: string | null = null

  function mount(el: HTMLElement): void {
    const initial = store.markdown || options.initialValue || ''
    const state = EditorState.create({
      doc: initial,
      extensions: [
        ...createEditorExtensions({
          placeholder: options.placeholder,
          plugins: options.plugins,
          readOnly: options.readOnly,
        }),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged) return
          const external = update.transactions.some((tr) => tr.annotation(externalSync))
          const edit = editFromUpdate(update)
          if (edit && options.onEdit) options.onEdit(edit, { external })
          if (external) return
          const text = update.state.doc.toString()
          if (edit) store.applyEditorEdit(edit, text)
          else store.setMarkdown(text, 'editor')
          lastEditorText = store.markdown
          options.onChange?.(text)
        }),
      ],
    })

    view.value = new EditorView({ state, parent: el })
    isReady.value = true
    store.setEditorReady(true)

    if (initial && !store.markdown) {
      store.setMarkdown(initial, 'editor')
    }
  }

  function destroy(): void {
    view.value?.destroy()
    view.value = null
    isReady.value = false
    store.setEditorReady(false)
  }

  function dispatchExternal(value: string): void {
    const currentView = view.value
    if (!currentView) return
    if (currentView.state.doc.toString() === value) return
    const { from, to } = currentView.state.selection.main
    currentView.dispatch({
      changes: { from: 0, to: currentView.state.doc.length, insert: value },
      selection: { anchor: Math.min(from, value.length), head: Math.min(to, value.length) },
      annotations: [externalSync.of(true), Transaction.addToHistory.of(false)],
    })
  }

  // Mount as soon as the host element is available; re-mount if it changes.
  watch(
    container,
    (el, _previous) => {
      if (view.value) destroy()
      if (el) mount(el)
    },
    { flush: 'post' },
  )

  // Mirror external store updates (setValue, reset, multi-editor sync) into the view.
  watch(
    () => store.markdown,
    (value) => {
      if (value === lastEditorText) {
        lastEditorText = null
        return
      }
      dispatchExternal(value)
    },
  )

  function focus(): void {
    view.value?.focus()
  }

  function getView(): EditorView | null {
    return view.value
  }

  function getValue(): string {
    return view.value ? view.value.state.doc.toString() : store.markdown
  }

  function setValue(value: string): void {
    store.setMarkdown(value, 'external')
    dispatchExternal(value)
  }

  function insertText(text: string): void {
    const currentView = view.value
    if (!currentView) return
    const { from, to } = currentView.state.selection.main
    currentView.dispatch({
      changes: { from, to, insert: text },
      selection: { anchor: from + text.length },
      scrollIntoView: true,
    })
    currentView.focus()
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      destroy()
    })
  }

  return { container, view, isReady, focus, getView, getValue, setValue, insertText, destroy }
}
