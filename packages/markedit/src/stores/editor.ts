import { ref, watch } from 'vue'
import { defineStore } from 'pinia'
import type { DocumentEdit, ThemeMode } from '../types'

export type MarkdownSource = 'editor' | 'external'

const CJK_PATTERN = /[\u3400-\u4dbf\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g
const LATIN_PATTERN = /[A-Za-z0-9_]+/g

function countLineBreaks(text: string): number {
  let count = 0
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) count += 1
  }
  return count
}

function countWords(text: string): number {
  const cjk = text.match(CJK_PATTERN)?.length ?? 0
  const latin = text.replace(CJK_PATTERN, ' ').match(LATIN_PATTERN)?.length ?? 0
  return cjk + latin
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export const useMarkeditStore = defineStore('markedit', () => {
  const markdown = ref('')
  const themeMode = ref<ThemeMode>('light')
  const scrollSyncEnabled = ref(true)
  const editorReady = ref(false)

  // Counters are kept incrementally in sync with edits so that displaying
  // statistics never rescans a multi-megabyte document on every keystroke.
  const charCount = ref(0)
  const lineCount = ref(1)
  const wordCount = ref(0)

  let lastSyncedText = markdown.value

  function recomputeCounts(value: string): void {
    charCount.value = value.length
    lineCount.value = countLineBreaks(value) + 1
    wordCount.value = countWords(value)
  }

  function setMarkdown(value: string, _source: MarkdownSource = 'external'): void {
    if (markdown.value === value) return
    recomputeCounts(value)
    lastSyncedText = value
    markdown.value = value
  }

  /**
   * Applies an incremental edit: updates the document string and adjusts
   * character/line/word counters using only the replaced range and its
   * immediate neighbours (no full-document scans).
   */
  function applyEditorEdit(edit: DocumentEdit, nextText?: string): void {
    const old = markdown.value
    const from = clamp(edit.from, 0, old.length)
    const to = clamp(edit.to, from, old.length)
    const removed = old.slice(from, to)
    const next = nextText ?? old.slice(0, from) + edit.insert + old.slice(to)
    if (next === old) return

    if (edit.insert.length > 0 || removed.length > 0) {
      const left = from > 0 ? old.charAt(from - 1) : ''
      const right = to < old.length ? old.charAt(to) : ''
      const before = countWords(left + removed + right)
      const after = countWords(left + edit.insert + right)
      wordCount.value = Math.max(0, wordCount.value + after - before)
      lineCount.value = Math.max(1, lineCount.value + countLineBreaks(edit.insert) - countLineBreaks(removed))
    }

    charCount.value = next.length
    lastSyncedText = next
    markdown.value = next
  }

  // Fallback for direct assignments to `store.markdown` outside the helpers.
  watch(
    markdown,
    (value) => {
      if (value === lastSyncedText) return
      recomputeCounts(value)
      lastSyncedText = value
    },
    { flush: 'sync' },
  )

  function setThemeMode(mode: ThemeMode): void {
    themeMode.value = mode
  }

  function setScrollSyncEnabled(enabled: boolean): void {
    scrollSyncEnabled.value = enabled
  }

  function setEditorReady(ready: boolean): void {
    editorReady.value = ready
  }

  return {
    markdown,
    themeMode,
    scrollSyncEnabled,
    editorReady,
    charCount,
    lineCount,
    wordCount,
    setMarkdown,
    applyEditorEdit,
    setThemeMode,
    setScrollSyncEnabled,
    setEditorReady,
  }
})
