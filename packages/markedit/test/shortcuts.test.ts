import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref, type EffectScope } from 'vue'
import { defaultShortcuts, useShortcuts } from '../src/composables/useShortcuts'
import type { UseEditorReturn } from '../src/composables/useEditor'

let scope: EffectScope

beforeEach(() => {
  scope = effectScope()
})

afterEach(() => {
  scope.stop()
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

function makeEditor(host: HTMLElement, value = '# doc') {
  const container = ref<HTMLElement | null>(host)
  const getValue = vi.fn(() => value)
  const editor = { container, getValue } as unknown as UseEditorReturn
  return { editor, container, getValue }
}

function press(
  target: EventTarget,
  init: KeyboardEventInit & { isComposing?: boolean; prevented?: boolean },
): KeyboardEvent {
  const { isComposing, prevented, ...keyInit } = init
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...keyInit })
  if (isComposing !== undefined) {
    Object.defineProperty(event, 'isComposing', { value: isComposing })
  }
  if (prevented) event.preventDefault()
  target.dispatchEvent(event)
  return event
}

describe('useShortcuts', () => {
  it('starts with the default bindings plus extras', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const { editor } = makeEditor(host)
    const extra = [{ id: 'quote', code: 'KeyQ', run: 'quote', description: 'Quote' }]
    let bindings: typeof defaultShortcuts = []
    scope.run(() => {
      bindings = useShortcuts({ editor, extra }).bindings
    })
    expect(bindings).toHaveLength(defaultShortcuts.length + 1)
    expect(defaultShortcuts.map((item) => item.id)).toContain('save')
  })

  it('runs toolbar actions for Mod chords and prevents default', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const { editor } = makeEditor(host)
    const execute = vi.fn(() => true)
    scope.run(() => {
      useShortcuts({ editor, toolbar: { execute } })
    })

    const bold = press(host, { code: 'KeyB', ctrlKey: true })
    expect(execute).toHaveBeenLastCalledWith('bold')
    expect(bold.defaultPrevented).toBe(true)

    // Meta (Cmd) works the same way.
    const italic = press(host, { code: 'KeyI', metaKey: true })
    expect(execute).toHaveBeenLastCalledWith('italic')
    expect(italic.defaultPrevented).toBe(true)

    // Shift-qualified bindings only match with Shift held.
    const strike = press(host, { code: 'KeyX', ctrlKey: true, shiftKey: true })
    expect(execute).toHaveBeenLastCalledWith('strikethrough')
    expect(strike.defaultPrevented).toBe(true)

    const before = execute.mock.calls.length
    const plainX = press(host, { code: 'KeyX', ctrlKey: true })
    expect(execute).toHaveBeenCalledTimes(before)
    expect(plainX.defaultPrevented).toBe(false)
  })

  it('saves via Mod+S without invoking the toolbar', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const { editor, getValue } = makeEditor(host, 'content')
    const execute = vi.fn(() => true)
    const onSave = vi.fn()
    scope.run(() => {
      useShortcuts({ editor, toolbar: { execute }, onSave })
    })

    const event = press(host, { code: 'KeyS', ctrlKey: true })
    expect(onSave).toHaveBeenCalledWith('content')
    expect(getValue).toHaveBeenCalled()
    expect(execute).not.toHaveBeenCalled()
    expect(event.defaultPrevented).toBe(true)

    // Saving without a callback still prevents the browser dialog.
    const other = document.createElement('div')
    document.body.appendChild(other)
    const second = makeEditor(other)
    scope.run(() => {
      useShortcuts({ editor: second.editor })
    })
    const event2 = press(other, { code: 'KeyS', ctrlKey: true })
    expect(event2.defaultPrevented).toBe(true)
  })

  it('ignores unhandled chords, IME composition and default-prevented events', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const { editor } = makeEditor(host)
    const execute = vi.fn(() => true)
    scope.run(() => {
      useShortcuts({ editor, toolbar: { execute } })
    })

    press(host, { code: 'KeyB' })
    press(host, { code: 'KeyB', ctrlKey: true, altKey: true })
    press(host, { code: 'KeyB', ctrlKey: true, isComposing: true })
    press(host, { code: 'KeyB', ctrlKey: true, prevented: true })
    press(host, { code: 'KeyZ', ctrlKey: true })
    expect(execute).not.toHaveBeenCalled()

    // When the toolbar declines the action, the event is left alone.
    execute.mockReturnValue(false)
    const declined = press(host, { code: 'KeyB', ctrlKey: true })
    expect(execute).toHaveBeenCalledWith('bold')
    expect(declined.defaultPrevented).toBe(false)
  })

  it('binds extra shortcut definitions', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const { editor } = makeEditor(host)
    const execute = vi.fn(() => true)
    scope.run(() => {
      useShortcuts({
        editor,
        toolbar: { execute },
        extra: [{ id: 'quote', code: 'KeyQ', run: 'quote', description: 'Quote' }],
      })
    })
    const event = press(host, { code: 'KeyQ', ctrlKey: true })
    expect(execute).toHaveBeenCalledWith('quote')
    expect(event.defaultPrevented).toBe(true)
  })

  it('re-binds when the container changes and cleans up on dispose', async () => {
    const first = document.createElement('div')
    const second = document.createElement('div')
    document.body.append(first, second)
    const { editor, container } = makeEditor(first)
    const execute = vi.fn(() => true)
    const localScope = effectScope()
    localScope.run(() => {
      useShortcuts({ editor, toolbar: { execute } })
    })

    press(first, { code: 'KeyB', ctrlKey: true })
    expect(execute).toHaveBeenCalledTimes(1)

    container.value = null
    await nextTick()
    press(first, { code: 'KeyB', ctrlKey: true })
    expect(execute).toHaveBeenCalledTimes(1)

    container.value = second
    await nextTick()
    press(second, { code: 'KeyI', ctrlKey: true })
    expect(execute).toHaveBeenLastCalledWith('italic')
    expect(execute).toHaveBeenCalledTimes(2)

    localScope.stop()
    press(second, { code: 'KeyB', ctrlKey: true })
    expect(execute).toHaveBeenCalledTimes(2)
  })
})
