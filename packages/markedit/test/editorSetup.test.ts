import { describe, expect, it, vi } from 'vitest'
import { EditorState } from '@codemirror/state'
import { createEditorExtensions } from '../src/core/editorSetup'
import type { MarkeditPlugin } from '../src/types'

describe('createEditorExtensions', () => {
  it('creates a default extension list', () => {
    const extensions = createEditorExtensions()
    expect(extensions.length).toBeGreaterThan(5)
    const state = EditorState.create({ doc: '# Hello', extensions })
    expect(state.doc.toString()).toBe('# Hello')
  })

  it('adds placeholder and readOnly extensions when requested', () => {
    const extensions = createEditorExtensions({ placeholder: 'Write…', readOnly: true })
    const state = EditorState.create({ doc: 'text', extensions })
    expect(state.readOnly).toBe(true)
    expect(extensions.length).toBeGreaterThan(createEditorExtensions().length)
  })

  it('collects plugin extensions as single values and arrays', () => {
    const single = vi.fn(() => ({ extension: 'single' }) as never)
    const multiple = vi.fn(() => [EditorState.tabSize.of(4)])
    const empty = vi.fn(() => undefined)
    const plugins: MarkeditPlugin[] = [
      { name: 'single', editorExtensions: single },
      { name: 'multiple', editorExtensions: multiple },
      { name: 'empty', editorExtensions: empty },
    ]
    const base = createEditorExtensions().length
    const extensions = createEditorExtensions({
      plugins,
      extraExtensions: [EditorState.lineSeparator.of('\n')],
    })
    expect(single).toHaveBeenCalledOnce()
    expect(multiple).toHaveBeenCalledOnce()
    expect(empty).toHaveBeenCalledOnce()
    expect(extensions.length).toBe(base + 3)
  })
})
