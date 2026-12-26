import MarkdownIt from 'markdown-it'
import taskLists from 'markdown-it-task-lists'
import type { MarkeditPlugin, PreviewBlock } from '@markedits/markedit'

export interface GfmPluginOptions {
  /** Render `[ ]` / `[x]` list items as checkboxes (default `true`). */
  taskLists?: boolean
}

const TASK_ITEM_PATTERN = /^\s*(?:[-*+]|\d+[.)])\s+\[[ xX]\](?:\s|$)/m

/** Whether a Markdown fragment contains a GitHub task list item. */
export function hasTaskList(markdown: string): boolean {
  return TASK_ITEM_PATTERN.test(markdown)
}

let taskListRenderer: MarkdownIt | null = null

function getTaskListRenderer(): MarkdownIt {
  if (!taskListRenderer) {
    taskListRenderer = new MarkdownIt({
      html: true,
      linkify: true,
      breaks: false,
      typographer: false,
    }).use(taskLists, { enabled: true, label: false, labelAfter: false })
  }
  return taskListRenderer
}

/**
 * Re-renders only task-list blocks with `markdown-it-task-lists`.
 * Tables and strikethrough are part of markdown-it's default preset, so they
 * are never installed twice.
 */
export function renderTaskListBlock(markdown: string): string {
  return getTaskListRenderer().render(markdown)
}

/**
 * GitHub Flavored Markdown plugin.
 *
 * - Tables and strikethrough: provided by markdown-it's default preset, no
 *   extra package is installed.
 * - Task lists: rendered with `markdown-it-task-lists` only for blocks that
 *   actually contain `[ ]` / `[x]` list items. `transformHtml` runs on the
 *   main thread after either engine (worker or local), so the Worker path
 *   stays active.
 */
export function gfmPlugin(options: GfmPluginOptions = {}): MarkeditPlugin {
  const enableTaskLists = options.taskLists ?? true

  return {
    name: '@markedits/plugin-gfm',
    transformHtml(html, markdown, block?: PreviewBlock) {
      if (!enableTaskLists) return html
      const source = block?.source ?? markdown
      if (!source || !source.includes('[') || !hasTaskList(source)) return html
      if (!html.includes('<li')) return html
      return renderTaskListBlock(source)
    },
  }
}

/** Alias for {@link gfmPlugin}. */
export const createGfmPlugin = gfmPlugin
