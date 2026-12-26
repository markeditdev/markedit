import MarkdownIt from 'markdown-it'
import { describe, expect, it } from 'vitest'
import { gfmPlugin, hasTaskList, renderTaskListBlock } from '../src/index'

function renderPlugin(markdown: string): string {
  const md = new MarkdownIt({ html: true, linkify: true })
  const baseHtml = md.render(markdown)
  const plugin = gfmPlugin()
  return plugin.transformHtml!(baseHtml, markdown)
}

describe('@markedits/plugin-gfm', () => {
  it('exposes the plugin contract and name', () => {
    const plugin = gfmPlugin()
    expect(plugin.name).toBe('@markedits/plugin-gfm')
    expect(typeof plugin.transformHtml).toBe('function')
    expect(plugin.setupMarkdownIt).toBeUndefined()
  })

  it('keeps markdown-it built-in tables and strikethrough working', () => {
    const html = renderPlugin('| A | B |\n| --- | --- |\n| 1 | 2 |\n\n~~old~~')
    expect(html).toContain('<table>')
    expect(html).toContain('<td>1</td>')
    expect(html).toContain('<s>old</s>')
  })

  it('renders task list items as checkboxes via markdown-it-task-lists', () => {
    const source = '- [x] done\n- [ ] todo\n- plain'
    expect(hasTaskList(source)).toBe(true)
    const html = renderPlugin(source)
    expect(html).toContain('contains-task-list')
    expect(html).toContain('task-list-item')
    expect(html).toContain('checked')
    expect(html).toContain('type="checkbox"')
    expect(html).toContain('plain')
  })

  it('leaves non task-list content untouched', () => {
    const source = '- plain item\n- another item'
    expect(hasTaskList(source)).toBe(false)
    const html = renderPlugin(source)
    expect(html).not.toContain('task-list-item')
  })

  it('supports disabling task lists', () => {
    const plugin = gfmPlugin({ taskLists: false })
    const source = '- [x] done'
    const md = new MarkdownIt()
    const html = plugin.transformHtml!(md.render(source), source)
    expect(html).not.toContain('checkbox')
  })

  it('handles ordered task list items', () => {
    const source = '1. [ ] first\n2. [x] second'
    expect(hasTaskList(source)).toBe(true)
    const html = renderTaskListBlock(source)
    expect(html).toContain('checkbox')
    expect(html.match(/type="checkbox"/g)?.length).toBe(2)
  })
})

describe('@markedits/plugin-gfm edge cases', () => {
  it('keeps html untouched when there is no rendered list or the source is empty', () => {
    const plugin = gfmPlugin()
    expect(plugin.transformHtml!('<p>paragraph</p>', '- [x] done')).toBe('<p>paragraph</p>')
    expect(plugin.transformHtml!('<ul><li>item</li></ul>', '')).toBe('<ul><li>item</li></ul>')
  })

  it('prefers the block source over the plain markdown argument', () => {
    const plugin = gfmPlugin()
    const html = '<ul><li>old</li></ul>'
    const output = plugin.transformHtml!(html, '- plain', {
      id: 1,
      startLine: 0,
      endLine: 2,
      html,
      textLength: 3,
      source: '- [x] done',
    })
    expect(output).toContain('task-list-item')
    expect(output).toContain('checkbox')
  })
})
