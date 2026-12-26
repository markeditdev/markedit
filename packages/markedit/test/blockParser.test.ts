import { describe, expect, it, vi } from 'vitest'
import {
  buildLineStarts,
  createMarkdownBlockParser,
  lineIndexAtOffset,
  MarkdownBlockParser,
} from '../src/core/blockParser'

describe('line helpers', () => {
  it('builds line start offsets and finds the line for an offset', () => {
    const starts = buildLineStarts('ab\ncde\n\nf')
    expect(starts).toEqual([0, 3, 7, 8])
    expect(lineIndexAtOffset(starts, 0)).toBe(0)
    expect(lineIndexAtOffset(starts, 2)).toBe(0)
    expect(lineIndexAtOffset(starts, 3)).toBe(1)
    expect(lineIndexAtOffset(starts, 6)).toBe(1)
    expect(lineIndexAtOffset(starts, 8)).toBe(3)
    expect(buildLineStarts('')).toEqual([0])
  })
})

describe('MarkdownBlockParser', () => {
  it('parses a document into top-level blocks with sources and line ranges', () => {
    const parser = createMarkdownBlockParser()
    const blocks = parser.setSource('# Title\n\nPara one\n\n```ts\nconst a = 1\n```\n\n- a\n- b', 0)
    expect(parser.version).toBe(0)
    expect(parser.doc).toBe('# Title\n\nPara one\n\n```ts\nconst a = 1\n```\n\n- a\n- b')
    expect(parser.lineCount).toBe(10)
    expect(parser.blocks).toBe(blocks)
    expect(blocks.length).toBe(4)
    expect(blocks[0]).toMatchObject({ startLine: 0, endLine: 1, source: '# Title' })
    expect(blocks[1]).toMatchObject({ startLine: 2, endLine: 3, source: 'Para one' })
    expect(blocks[2]?.html).toContain('<code')
    expect(blocks[2]?.source).toContain('```ts')
    expect(blocks[3]?.html).toContain('<li>')
    expect(blocks[0]?.textLength).toBe('Title\n'.length)
  })

  it('returns null when versions are not consecutive', () => {
    const parser = new MarkdownBlockParser()
    parser.setSource('hello', 2)
    expect(parser.applyEdit({ from: 0, to: 0, insert: 'x' }, 2)).toBeNull()
    expect(parser.applyEdit({ from: 0, to: 0, insert: 'x' }, 4)).toBeNull()
  })

  it('applies plain text insertions and deletions with patches', () => {
    const parser = new MarkdownBlockParser()
    parser.setSource('# Title\n\nHello world\n\nTail', 0)
    const patch = parser.applyEdit({ from: 15, to: 20, insert: 'Marked' }, 1)
    expect(patch).not.toBeNull()
    expect(patch?.version).toBe(1)
    expect(patch?.lineDelta).toBe(0)
    expect(patch?.totalLines).toBe(5)
    expect(parser.doc).toBe('# Title\n\nHello Marked\n\nTail')
    expect(parser.version).toBe(1)
    expect(parser.blocks.map((block) => block.source)).toContain('Hello Marked')

    const second = parser.applyEdit({ from: 9, to: 21, insert: 'Again' }, 2)
    expect(second?.lineDelta).toBe(0)
    expect(parser.doc).toBe('# Title\n\nAgain\n\nTail')

    // Touch the trailing block so the trailing-shift path is exercised.
    const tail = parser.applyEdit({ from: 20, to: 20, insert: '!' }, 3)
    expect(tail?.lineDelta).toBe(0)
    expect(parser.doc.endsWith('Tail!')).toBe(true)
  })

  it('inserts new lines and shifts trailing blocks', () => {
    const parser = new MarkdownBlockParser()
    parser.setSource('# A\n\nFirst\n\nSecond\n\nThird', 0)
    const before = parser.blocks.length
    const patch = parser.applyEdit({ from: 5, to: 5, insert: 'Line 1\nLine 2\n' }, 1)
    expect(patch?.lineDelta).toBe(2)
    expect(patch?.totalLines).toBe(9)
    expect(parser.doc).toContain('Line 1\nLine 2\nFirst')
    expect(parser.blocks.length).toBeGreaterThanOrEqual(before)
    const third = parser.blocks.find((block) => block.source === 'Third')
    expect(third?.startLine).toBe(8)
    expect(third?.endLine).toBe(9)

    const removed = parser.applyEdit({ from: 5, to: 19, insert: '' }, 2)
    expect(removed?.lineDelta).toBe(-2)
    expect(parser.doc).toBe('# A\n\nFirst\n\nSecond\n\nThird')
  })

  it('handles edits in an empty document and blank-line merges', () => {
    const parser = new MarkdownBlockParser()
    const emptyBlocks = parser.setSource('', 0)
    expect(emptyBlocks).toEqual([])
    const inserted = parser.applyEdit({ from: 0, to: 0, insert: 'Hello\n\nWorld' }, 1)
    expect(inserted?.lineDelta).toBe(2)
    expect(parser.doc).toBe('Hello\n\nWorld')
    expect(parser.blocks.length).toBe(2)

    // Deleting the blank line merges the two paragraphs.
    const merged = parser.applyEdit({ from: 5, to: 7, insert: '\n' }, 2)
    expect(merged?.lineDelta).toBe(-1)
    expect(parser.doc).toBe('Hello\nWorld')
    expect(parser.blocks.some((block) => block.html.includes('Hello\nWorld'))).toBe(true)

    // Insert at the end of the document.
    const appended = parser.applyEdit({ from: parser.doc.length, to: parser.doc.length, insert: '\n\nTail' }, 3)
    expect(appended?.lineDelta).toBe(2)
    expect(parser.doc.endsWith('Tail')).toBe(true)
  })

  it('clamps out-of-range offsets and handles multi-line replacements', () => {
    const parser = new MarkdownBlockParser()
    parser.setSource('alpha\nbeta', 0)
    const patch = parser.applyEdit({ from: -10, to: 999, insert: 'x\ny\nz' }, 1)
    expect(patch?.lineDelta).toBe(1)
    expect(parser.doc).toBe('x\ny\nz')
    expect(parser.applyEdit({ from: 0, to: 0, insert: '' }, 2)).not.toBeNull()
    expect(parser.doc).toBe('x\ny\nz')
  })

  it('disposes plugin resources through the renderer', () => {
    const dispose = vi.fn()
    const parser = new MarkdownBlockParser({ plugins: [{ name: 'p', dispose }] })
    parser.setSource('text', 0)
    parser.dispose()
    expect(dispose).toHaveBeenCalledOnce()
  })
})
