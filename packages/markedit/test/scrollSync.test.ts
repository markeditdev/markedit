import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref, shallowRef, type EffectScope } from 'vue'
import type { EditorView } from '@codemirror/view'
import { useScrollSync } from '../src/composables/useScrollSync'
import type { UseEditorReturn } from '../src/composables/useEditor'

interface FakeScroller {
  el: HTMLElement
  setScrollTop: (value: number) => void
  fire: (type: 'scroll') => void
  listenerCount: () => number
}

function makeScroller(scrollHeight: number, clientHeight: number): FakeScroller {
  const listeners = new Map<string, Set<EventListener>>()
  const state = { scrollTop: 0, scrollHeight, clientHeight }
  const el = {
    get scrollTop() {
      return state.scrollTop
    },
    set scrollTop(value: number) {
      state.scrollTop = value
    },
    get scrollHeight() {
      return state.scrollHeight
    },
    get clientHeight() {
      return state.clientHeight
    },
    addEventListener(type: string, listener: EventListener) {
      let set = listeners.get(type)
      if (!set) {
        set = new Set()
        listeners.set(type, set)
      }
      set.add(listener)
    },
    removeEventListener(type: string, listener: EventListener) {
      listeners.get(type)?.delete(listener)
    },
  } as unknown as HTMLElement

  return {
    el,
    setScrollTop(value: number) {
      state.scrollTop = value
    },
    fire(type: 'scroll') {
      for (const listener of [...(listeners.get(type) ?? [])]) {
        listener(new Event(type))
      }
    },
    listenerCount: () => listeners.get('scroll')?.size ?? 0,
  }
}

let scope: EffectScope
let rafQueue: FrameRequestCallback[]

beforeEach(() => {
  scope = effectScope()
  rafQueue = []
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    rafQueue.push(callback)
    return rafQueue.length
  })
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
})

afterEach(() => {
  scope.stop()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function flushFrame(): void {
  const callbacks = rafQueue.splice(0)
  for (const callback of callbacks) callback(0)
}

function setup(editorScroller: FakeScroller, previewScroller: FakeScroller) {
  const view = { scrollDOM: editorScroller.el } as unknown as EditorView
  const editor = { view: shallowRef<EditorView | null>(view) } as unknown as UseEditorReturn
  const preview = ref<HTMLElement | null>(previewScroller.el)
  let api!: ReturnType<typeof useScrollSync>
  scope.run(() => {
    api = useScrollSync(editor, preview)
  })
  return { view, editor, preview, api }
}

describe('useScrollSync', () => {
  it('syncs proportional scroll from editor to preview and back', () => {
    const editorScroller = makeScroller(1000, 200) // max 800
    const previewScroller = makeScroller(2000, 500) // max 1500
    const { api } = setup(editorScroller, previewScroller)
    expect(editorScroller.listenerCount()).toBe(1)
    expect(previewScroller.listenerCount()).toBe(1)

    // Halfway through the editor -> halfway through the preview.
    editorScroller.setScrollTop(400)
    editorScroller.fire('scroll')
    expect(previewScroller.el.scrollTop).toBe(750)

    // The echoed scroll event at the expected position is ignored.
    previewScroller.fire('scroll')
    expect(editorScroller.el.scrollTop).toBe(400)

    // A second editor scroll while still inside the same frame is ignored.
    editorScroller.setScrollTop(500)
    editorScroller.fire('scroll')
    expect(previewScroller.el.scrollTop).toBe(750)

    flushFrame()
    editorScroller.setScrollTop(500)
    editorScroller.fire('scroll')
    expect(previewScroller.el.scrollTop).toBe(937.5)

    flushFrame()
    // Reverse direction: preview 300 -> editor 160.
    previewScroller.setScrollTop(300)
    previewScroller.fire('scroll')
    expect(editorScroller.el.scrollTop).toBe(160)

    // Echoed event at the expected editor position is ignored, repeated preview
    // scrolls within the same frame are ignored too.
    editorScroller.fire('scroll')
    previewScroller.setScrollTop(600)
    previewScroller.fire('scroll')
    expect(editorScroller.el.scrollTop).toBe(160)

    flushFrame()
    previewScroller.setScrollTop(600)
    previewScroller.fire('scroll')
    expect(editorScroller.el.scrollTop).toBe(320)

    api.stop()
    expect(editorScroller.listenerCount()).toBe(0)
    expect(previewScroller.listenerCount()).toBe(0)
  })

  it('breaks out of a sync when the other side moves elsewhere', () => {
    const editorScroller = makeScroller(1000, 200)
    const previewScroller = makeScroller(2000, 500)
    setup(editorScroller, previewScroller)

    // Editor initiates a sync to preview 750.
    editorScroller.setScrollTop(400)
    editorScroller.fire('scroll')
    expect(previewScroller.el.scrollTop).toBe(750)

    // Preview was also moved by the user: expected position no longer matches.
    previewScroller.setScrollTop(300)
    previewScroller.fire('scroll')
    expect(editorScroller.el.scrollTop).toBe(160)
    flushFrame()

    // Preview initiates a sync to editor 320, then the editor moves elsewhere.
    previewScroller.setScrollTop(600)
    previewScroller.fire('scroll')
    expect(editorScroller.el.scrollTop).toBe(320)
    editorScroller.setScrollTop(800)
    editorScroller.fire('scroll')
    expect(previewScroller.el.scrollTop).toBe(1500)
  })

  it('treats non-scrollable sides as ratio zero', () => {
    const editorScroller = makeScroller(200, 200)
    const previewScroller = makeScroller(500, 500)
    setup(editorScroller, previewScroller)

    editorScroller.setScrollTop(50)
    editorScroller.fire('scroll')
    expect(previewScroller.el.scrollTop).toBe(0)

    flushFrame()
    previewScroller.setScrollTop(100)
    previewScroller.fire('scroll')
    expect(editorScroller.el.scrollTop).toBe(0)
  })

  it('honours the enabled guard and stops when elements are unbound', async () => {
    const editorScroller = makeScroller(1000, 200)
    const previewScroller = makeScroller(2000, 500)
    const view = { scrollDOM: editorScroller.el } as unknown as EditorView
    const editor = { view: shallowRef<EditorView | null>(view) } as unknown as UseEditorReturn
    const preview = ref<HTMLElement | null>(previewScroller.el)
    let enabled = false
    scope.run(() => {
      useScrollSync(editor, preview, { enabled: () => enabled })
    })

    editorScroller.setScrollTop(400)
    editorScroller.fire('scroll')
    expect(previewScroller.el.scrollTop).toBe(0)

    previewScroller.setScrollTop(750)
    previewScroller.fire('scroll')
    expect(editorScroller.el.scrollTop).toBe(400)

    enabled = true
    editorScroller.setScrollTop(200)
    editorScroller.fire('scroll')
    expect(previewScroller.el.scrollTop).toBe(375)

    preview.value = null
    await nextTick()
    expect(editorScroller.listenerCount()).toBe(0)
    expect(previewScroller.listenerCount()).toBe(0)

    preview.value = previewScroller.el
    await nextTick()
    expect(previewScroller.listenerCount()).toBe(1)

    editor.view.value = null
    await nextTick()
    expect(previewScroller.listenerCount()).toBe(0)
  })
})
