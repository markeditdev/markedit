import { ref, watch, type Ref } from 'vue'
import { EditorState, StateEffect } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import {
  insertHorizontalRule,
  insertLink,
  insertTable,
  toggleCodeBlock,
  toggleHeading,
  toggleLinePrefix,
  toggleOrderedList,
  wrapSelection,
} from '../core/commands'
import type { UseEditorReturn } from './useEditor'

export type ToolbarActionId =
  | 'heading1'
  | 'heading2'
  | 'heading3'
  | 'bold'
  | 'italic'
  | 'strikethrough'
  | 'inlineCode'
  | 'quote'
  | 'bulletList'
  | 'orderedList'
  | 'codeBlock'
  | 'link'
  | 'image'
  | 'table'
  | 'horizontalRule'

export interface ToolbarAction {
  id: ToolbarActionId
  /** Short human readable name without the shortcut suffix. */
  name: string
  /** Short glyph / label rendered inside the toolbar button (fallback/aria). */
  label: string
  /** Human readable title, including the formatted shortcut when available. */
  title: string
  /** Shortcut in `Mod+Key` notation, e.g. `Mod+B`. */
  shortcut?: string
  group: string
}

export interface ToolbarGroup {
  name: string
  actions: ToolbarAction[]
}

export interface UseToolbarReturn {
  actions: ToolbarAction[]
  groups: ToolbarGroup[]
  /** Formatting actions that apply to the current selection / line. */
  active: Ref<Set<ToolbarActionId>>
  execute: (actionId: string) => boolean
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

/** Formats `Mod+Shift+X` for display: `Ctrl+Shift+X` or `⌘+Shift+X`. */
export function formatShortcut(shortcut: string): string {
  return shortcut.replace(/Mod/g, isMac ? '⌘' : 'Ctrl')
}

interface ActionDefinition {
  id: ToolbarActionId
  label: string
  title: string
  group: string
  shortcut?: string
}

const ACTION_DEFINITIONS: ActionDefinition[] = [
  { id: 'heading1', label: 'H1', title: 'Heading 1', group: 'heading' },
  { id: 'heading2', label: 'H2', title: 'Heading 2', group: 'heading' },
  { id: 'heading3', label: 'H3', title: 'Heading 3', group: 'heading' },
  { id: 'bold', label: 'B', title: 'Bold', group: 'inline', shortcut: 'Mod+B' },
  { id: 'italic', label: 'I', title: 'Italic', group: 'inline', shortcut: 'Mod+I' },
  { id: 'strikethrough', label: 'S', title: 'Strikethrough', group: 'inline', shortcut: 'Mod+Shift+X' },
  { id: 'inlineCode', label: '`', title: 'Inline code', group: 'inline', shortcut: 'Mod+`' },
  { id: 'quote', label: '>', title: 'Quote', group: 'block' },
  { id: 'bulletList', label: '•', title: 'Bullet list', group: 'block' },
  { id: 'orderedList', label: '1.', title: 'Ordered list', group: 'block' },
  { id: 'codeBlock', label: '{ }', title: 'Code block', group: 'block', shortcut: 'Mod+Shift+C' },
  { id: 'link', label: 'Link', title: 'Insert link', group: 'insert', shortcut: 'Mod+K' },
  { id: 'image', label: 'Img', title: 'Insert image', group: 'insert' },
  { id: 'table', label: 'Table', title: 'Insert table', group: 'insert' },
  { id: 'horizontalRule', label: '—', title: 'Horizontal rule', group: 'insert' },
]

const TOOLBAR_ACTIONS: ToolbarAction[] = ACTION_DEFINITIONS.map((definition) => ({
  id: definition.id,
  name: definition.title,
  label: definition.label,
  title: definition.shortcut
    ? `${definition.title} (${formatShortcut(definition.shortcut)})`
    : definition.title,
  shortcut: definition.shortcut,
  group: definition.group,
}))

const TOOLBAR_GROUPS: ToolbarGroup[] = (() => {
  const groups: ToolbarGroup[] = []
  for (const action of TOOLBAR_ACTIONS) {
    let group = groups.find((item) => item.name === action.group)
    if (!group) {
      group = { name: action.group, actions: [] }
      groups.push(group)
    }
    group.actions.push(action)
  }
  return groups
})()

function markerPairAround(before: string, after: string, marker: string): boolean {
  if (before.endsWith(marker) && after.startsWith(marker)) return true
  return before.lastIndexOf(marker) !== -1 && after.indexOf(marker) !== -1
}

/** Derives which formatting actions apply at the primary selection. */
export function detectActiveActions(state: EditorState): Set<ToolbarActionId> {
  const active = new Set<ToolbarActionId>()
  const selection = state.selection.main
  const line = state.doc.lineAt(selection.from)
  const lineText = line.text
  const before = lineText.slice(0, selection.from - line.from)
  const after = lineText.slice(selection.to - line.from)

  const heading = /^\s{0,3}(#{1,6})\s/.exec(lineText)
  if (heading) {
    const level = heading[1]!.length
    if (level <= 3) active.add(`heading${level}` as ToolbarActionId)
  }
  if (/^\s{0,3}>\s?/.test(lineText)) active.add('quote')
  if (/^\s{0,3}[-*+]\s+/.test(lineText)) active.add('bulletList')
  if (/^\s{0,3}\d+[.)]\s+/.test(lineText)) active.add('orderedList')
  if (/^\s{0,3}(```|~~~)/.test(lineText)) active.add('codeBlock')

  if (markerPairAround(before, after, '**') || markerPairAround(before, after, '__')) {
    active.add('bold')
  } else if (markerPairAround(before, after, '*') || markerPairAround(before, after, '_')) {
    active.add('italic')
  }
  if (markerPairAround(before, after, '~~')) active.add('strikethrough')
  if (before.lastIndexOf('`') !== -1 && after.indexOf('`') !== -1) active.add('inlineCode')
  return active
}

/**
 * Declarative formatting toolbar. Every action maps to a CodeMirror command in
 * `core/commands`; the view layer only renders the returned groups.
 */
export function useToolbar(editor: UseEditorReturn): UseToolbarReturn {
  const active = ref<Set<ToolbarActionId>>(new Set()) as Ref<Set<ToolbarActionId>>

  watch(
    editor.view,
    (view) => {
      if (!view) {
        active.value = new Set()
        return
      }
      const refresh = (state: EditorState): void => {
        active.value = detectActiveActions(state)
      }
      const listener = EditorView.updateListener.of((update) => {
        if (update.selectionSet || update.docChanged || update.viewportChanged) {
          refresh(update.state)
        }
      })
      view.dispatch({ effects: StateEffect.appendConfig.of(listener) })
      refresh(view.state)
    },
    { immediate: true },
  )

  function execute(actionId: string): boolean {
    const view = editor.view.value
    if (!view) return false

    switch (actionId) {
      case 'heading1':
        toggleHeading(view, 1)
        return true
      case 'heading2':
        toggleHeading(view, 2)
        return true
      case 'heading3':
        toggleHeading(view, 3)
        return true
      case 'bold':
        wrapSelection(view, '**', '**', 'bold text')
        return true
      case 'italic':
        wrapSelection(view, '*', '*', 'italic text')
        return true
      case 'strikethrough':
        wrapSelection(view, '~~', '~~', 'strikethrough')
        return true
      case 'inlineCode':
        wrapSelection(view, '`', '`', 'code')
        return true
      case 'quote':
        toggleLinePrefix(view, '> ')
        return true
      case 'bulletList':
        toggleLinePrefix(view, '- ', /^[-*+]\s+/)
        return true
      case 'orderedList':
        toggleOrderedList(view)
        return true
      case 'codeBlock':
        toggleCodeBlock(view)
        return true
      case 'link':
        insertLink(view, 'link')
        return true
      case 'image':
        insertLink(view, 'image')
        return true
      case 'table':
        insertTable(view)
        return true
      case 'horizontalRule':
        insertHorizontalRule(view)
        return true
      default:
        return false
    }
  }

  return { actions: TOOLBAR_ACTIONS, groups: TOOLBAR_GROUPS, active, execute }
}
