import { getCurrentScope, onScopeDispose, watch, type Ref } from 'vue'
import type { UseEditorReturn } from './useEditor'

export interface UseScrollSyncOptions {
  /** Toggle sync at runtime without re-binding listeners. */
  enabled?: () => boolean
}

export interface UseScrollSyncReturn {
  stop: () => void
}

function scrollRatio(el: HTMLElement): number {
  const max = el.scrollHeight - el.clientHeight
  return max > 0 ? el.scrollTop / max : 0
}

/**
 * Bidirectional proportional scroll sync between the CodeMirror scroller and
 * the preview container. A `syncing` guard plus an expected-position check
 * prevents feedback loops when one side scrolls the other programmatically.
 */
export function useScrollSync(
  editor: UseEditorReturn,
  preview: Ref<HTMLElement | null>,
  options: UseScrollSyncOptions = {},
): UseScrollSyncReturn {
  let cleanup: (() => void) | null = null
  let syncing: 'editor' | 'preview' | null = null
  let expectedPreviewTop = -1
  let expectedEditorTop = -1
  let releaseFrame = 0

  function release(): void {
    cancelAnimationFrame(releaseFrame)
    releaseFrame = requestAnimationFrame(() => {
      syncing = null
    })
  }

  function stop(): void {
    cleanup?.()
    cleanup = null
    syncing = null
    cancelAnimationFrame(releaseFrame)
  }

  watch(
    [() => editor.view.value, preview],
    ([view, previewEl]) => {
      stop()
      if (!view || !previewEl) return

      const editorScroller = view.scrollDOM
      const isEnabled = options.enabled ?? (() => true)

      const onEditorScroll = (): void => {
        if (!isEnabled()) return
        if (syncing === 'preview') {
          if (expectedEditorTop >= 0 && Math.abs(editorScroller.scrollTop - expectedEditorTop) <= 1) return
          syncing = null
        }
        if (syncing === 'editor') return

        syncing = 'editor'
        const maxPreview = Math.max(0, previewEl.scrollHeight - previewEl.clientHeight)
        const target = scrollRatio(editorScroller) * maxPreview
        expectedPreviewTop = target
        previewEl.scrollTop = target
        release()
      }

      const onPreviewScroll = (): void => {
        if (!isEnabled()) return
        if (syncing === 'editor') {
          if (expectedPreviewTop >= 0 && Math.abs(previewEl.scrollTop - expectedPreviewTop) <= 1) return
          syncing = null
        }
        if (syncing === 'preview') return

        syncing = 'preview'
        const maxEditor = Math.max(0, editorScroller.scrollHeight - editorScroller.clientHeight)
        const target = scrollRatio(previewEl) * maxEditor
        expectedEditorTop = target
        editorScroller.scrollTop = target
        release()
      }

      editorScroller.addEventListener('scroll', onEditorScroll, { passive: true })
      previewEl.addEventListener('scroll', onPreviewScroll, { passive: true })
      cleanup = () => {
        editorScroller.removeEventListener('scroll', onEditorScroll)
        previewEl.removeEventListener('scroll', onPreviewScroll)
      }
    },
    { immediate: true },
  )

  if (getCurrentScope()) {
    onScopeDispose(stop)
  }

  return { stop }
}
