import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useMarkeditStore } from '../src/stores/editor'
import { tryUseMarkeditStore } from '../src/stores/context'

beforeEach(() => {
  setActivePinia(createPinia())
})

describe('markedit store', () => {
  it('recomputes character, line and word counters on setMarkdown', () => {
    const store = useMarkeditStore()
    expect(store.markdown).toBe('')
    expect(store.charCount).toBe(0)
    expect(store.lineCount).toBe(1)
    expect(store.wordCount).toBe(0)

    const text = 'Hello world\n你好世界\nfoo_bar 123'
    store.setMarkdown(text)
    expect(store.markdown).toBe(text)
    expect(store.charCount).toBe(text.length)
    expect(store.lineCount).toBe(3)
    expect(store.wordCount).toBe(8)

    // Setting the same text again is a no-op.
    store.setMarkdown(text, 'editor')
    expect(store.charCount).toBe(text.length)
  })

  it('applies incremental edits and adjusts counters from the changed range', () => {
    const store = useMarkeditStore()
    store.setMarkdown('Hello world')
    expect(store.wordCount).toBe(2)

    store.applyEditorEdit({ from: 5, to: 5, insert: ' brave' })
    expect(store.markdown).toBe('Hello brave world')
    expect(store.charCount).toBe(17)
    expect(store.wordCount).toBe(3)
    expect(store.lineCount).toBe(1)

    store.applyEditorEdit({ from: 0, to: 0, insert: 'line\n' })
    expect(store.markdown).toBe('line\nHello brave world')
    expect(store.lineCount).toBe(2)
    expect(store.wordCount).toBe(4)

    // Replacing across word boundaries keeps counts balanced.
    store.applyEditorEdit({ from: 0, to: 5, insert: 'section\n' })
    expect(store.markdown).toBe('section\nHello brave world')
    expect(store.lineCount).toBe(2)

    // No-op edits return early.
    store.applyEditorEdit({ from: 0, to: 0, insert: '' })
    expect(store.markdown).toBe('section\nHello brave world')
  })

  it('clamps out-of-range edits and accepts explicit next text', () => {
    const store = useMarkeditStore()
    store.setMarkdown('a\nb\nc')
    store.applyEditorEdit({ from: -10, to: 999, insert: 'x' })
    expect(store.markdown).toBe('x')
    expect(store.charCount).toBe(1)
    expect(store.lineCount).toBe(1)
    expect(store.wordCount).toBe(1)

    store.applyEditorEdit({ from: 0, to: 0, insert: 'y' }, 'explicit text')
    expect(store.markdown).toBe('explicit text')
    expect(store.charCount).toBe('explicit text'.length)
    expect(store.lineCount).toBe(1)
  })

  it('falls back to a full recount for direct markdown assignments', () => {
    const store = useMarkeditStore()
    store.markdown = 'direct 你好\nvalue'
    expect(store.charCount).toBe('direct 你好\nvalue'.length)
    expect(store.lineCount).toBe(2)
    expect(store.wordCount).toBe(4)

    // Assigning the same value does not trigger a recount loop.
    store.markdown = 'direct 你好\nvalue'
    expect(store.lineCount).toBe(2)
  })

  it('updates simple settings through setters and refs', () => {
    const store = useMarkeditStore()
    expect(store.themeMode).toBe('light')
    expect(store.scrollSyncEnabled).toBe(true)
    expect(store.editorReady).toBe(false)

    store.setThemeMode('dark')
    store.setScrollSyncEnabled(false)
    store.setEditorReady(true)
    expect(store.themeMode).toBe('dark')
    expect(store.scrollSyncEnabled).toBe(false)
    expect(store.editorReady).toBe(true)
  })

  it('resolves the shared store only when Pinia is active', () => {
    expect(tryUseMarkeditStore()).toBe(useMarkeditStore())
    setActivePinia(undefined)
    expect(tryUseMarkeditStore()).toBeNull()
  })
})
