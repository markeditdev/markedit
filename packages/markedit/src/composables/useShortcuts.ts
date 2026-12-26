import { getCurrentScope, onScopeDispose, watch } from 'vue'
import type { UseEditorReturn } from './useEditor'
import type { UseToolbarReturn } from './useToolbar'

export interface ShortcutDefinition {
  id: string
  /** `KeyboardEvent.code`, e.g. `KeyB` or `Backquote`. */
  code: string
  shift?: boolean
  /** Toolbar action id, or the special `save` handler. */
  run: string
  description: string
}

/** Mod = Ctrl on Windows/Linux, Cmd on macOS. */
export const defaultShortcuts: ShortcutDefinition[] = [
  { id: 'bold', code: 'KeyB', run: 'bold', description: 'Bold' },
  { id: 'italic', code: 'KeyI', run: 'italic', description: 'Italic' },
  { id: 'strikethrough', code: 'KeyX', shift: true, run: 'strikethrough', description: 'Strikethrough' },
  { id: 'link', code: 'KeyK', run: 'link', description: 'Insert link' },
  { id: 'inlineCode', code: 'Backquote', run: 'inlineCode', description: 'Inline code' },
  { id: 'codeBlock', code: 'KeyC', shift: true, run: 'codeBlock', description: 'Code block' },
  { id: 'save', code: 'KeyS', run: 'save', description: 'Save' },
]

export interface UseShortcutsOptions {
  editor: UseEditorReturn
  toolbar?: Pick<UseToolbarReturn, 'execute'>
  onSave?: (markdown: string) => void
  extra?: ShortcutDefinition[]
}

export interface UseShortcutsReturn {
  bindings: ShortcutDefinition[]
}

/**
 * Binds Mod-based keyboard shortcuts while focus is inside the editor host.
 * The listener runs in the capture phase so CodeMirror's own keymap does not
 * also consume the same chord. IME composition is ignored.
 */
export function useShortcuts(options: UseShortcutsOptions): UseShortcutsReturn {
  const bindings = [...defaultShortcuts, ...(options.extra ?? [])]
  let detach: (() => void) | null = null

  watch(
    options.editor.container,
    (el) => {
      detach?.()
      detach = null
      if (!el) return

      const onKeyDown = (event: KeyboardEvent): void => {
        if (event.isComposing || event.defaultPrevented) return
        if (!(event.metaKey || event.ctrlKey) || event.altKey) return

        const binding = bindings.find(
          (item) => item.code === event.code && Boolean(item.shift) === event.shiftKey,
        )
        if (!binding) return

        if (binding.run === 'save') {
          event.preventDefault()
          options.onSave?.(options.editor.getValue())
          return
        }

        if (options.toolbar?.execute(binding.run)) {
          event.preventDefault()
          event.stopPropagation()
        }
      }

      el.addEventListener('keydown', onKeyDown, true)
      detach = () => el.removeEventListener('keydown', onKeyDown, true)
    },
    { immediate: true },
  )

  if (getCurrentScope()) {
    onScopeDispose(() => {
      detach?.()
      detach = null
    })
  }

  return { bindings }
}
