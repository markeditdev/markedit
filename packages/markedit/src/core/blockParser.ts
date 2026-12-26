import type { Token } from 'markdown-it'
import { createMarkdownRenderer } from './renderer'
import type { BlockPatch, DocumentEdit, MarkeditPlugin, PreviewBlock } from '../types'

export interface MarkdownBlockParserOptions {
  plugins?: MarkeditPlugin[]
}

interface TokenGroup {
  tokens: Token[]
  map: [number, number] | null
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** Start offset of every line in `text`. Line count equals the array length. */
export function buildLineStarts(text: string): number[] {
  const starts: number[] = [0]
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) starts.push(i + 1)
  }
  return starts
}

/** Index of the line containing `offset`. */
export function lineIndexAtOffset(starts: number[], offset: number): number {
  let lo = 0
  let hi = starts.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (starts[mid]! <= offset) lo = mid
    else hi = mid - 1
  }
  return lo
}

/** Start offsets of lines stored separately (no line break character). */
function startsFromLines(lines: string[]): number[] {
  const starts = new Array<number>(lines.length)
  let offset = 0
  for (let i = 0; i < lines.length; i += 1) {
    starts[i] = offset
    offset += lines[i]!.length + 1
  }
  return starts
}

/** Groups flat markdown-it tokens into top-level blocks with source line maps. */
function groupTopLevelTokens(tokens: Token[]): TokenGroup[] {
  const groups: TokenGroup[] = []
  let i = 0
  while (i < tokens.length) {
    const start = i
    const first = tokens[i]!
    if (first.nesting === 1) {
      let depth = 0
      do {
        depth += tokens[i]!.nesting
        i += 1
      } while (i < tokens.length && depth > 0)
    } else {
      i += 1
    }
    const groupTokens = tokens.slice(start, i)
    let map: [number, number] | null = null
    for (const token of groupTokens) {
      if (token.map && token.level === 0) {
        map = [token.map[0]!, token.map[1]!]
        break
      }
    }
    if (!map) {
      for (const token of groupTokens) {
        if (token.map) {
          map = [token.map[0]!, token.map[1]!]
          break
        }
      }
    }
    groups.push({ tokens: groupTokens, map })
  }
  return groups
}

function visibleTextLength(html: string): number {
  return html.replace(/<[^>]*>/g, '').length
}

/**
 * Block-level Markdown parser with incremental re-parsing.
 *
 * Used inside the render Web Worker and as the main-thread fallback. The full
 * document is parsed once; afterwards every edit re-parses only the region
 * around the affected blocks (expanded by one neighbour on each side) and
 * returns a splice patch. The document is stored as an array of lines so an
 * edit never scans or copies the full source text.
 */
export class MarkdownBlockParser {
  private readonly renderer
  private readonly md
  private nextId = 1
  private _version = -1
  private _lines: string[] = ['']
  private _lineStarts: number[] = [0]
  private _blocks: PreviewBlock[] = []

  constructor(options: MarkdownBlockParserOptions = {}) {
    this.renderer = createMarkdownRenderer(options.plugins ?? [])
    this.md = this.renderer.md
  }

  get version(): number {
    return this._version
  }

  get doc(): string {
    return this._lines.join('\n')
  }

  get blocks(): PreviewBlock[] {
    return this._blocks
  }

  get lineCount(): number {
    return this._lines.length
  }

  /** Full parse of `doc`. Sets the parser's expected version. */
  setSource(doc: string, version: number): PreviewBlock[] {
    this._lines = doc.split('\n')
    this._lineStarts = startsFromLines(this._lines)
    this._version = version
    this._blocks = this.parseBlocks(doc, 0, this._lines)
    return this._blocks
  }

  /**
   * Applies `edit` to the internal document and incrementally re-parses only
   * the affected block region. Returns a patch, or `null` when `version` does
   * not match `previous version + 1` (the caller should resync).
   */
  applyEdit(edit: DocumentEdit, version: number): BlockPatch | null {
    if (version !== this._version + 1) return null

    const oldLines = this._lines
    const oldStarts = this._lineStarts
    const oldLineCount = oldLines.length
    const lastLine = oldLines[oldLineCount - 1]!
    const oldLength = oldStarts[oldLineCount - 1]! + lastLine.length

    const from = clamp(edit.from, 0, oldLength)
    const to = clamp(edit.to, from, oldLength)
    const startLine = lineIndexAtOffset(oldStarts, from)
    const endLine = lineIndexAtOffset(oldStarts, to)
    const fromCol = from - oldStarts[startLine]!
    const toCol = to - oldStarts[endLine]!

    // Replace the affected lines locally; the rest of the line array is shared.
    const prefix = oldLines[startLine]!.slice(0, fromCol)
    const suffix = oldLines[endLine]!.slice(toCol)
    const inserted = edit.insert.split('\n')
    const replacement =
      inserted.length === 1
        ? [prefix + inserted[0]! + suffix]
        : [prefix + inserted[0]!, ...inserted.slice(1, -1), inserted[inserted.length - 1]! + suffix]
    const removedLineCount = endLine - startLine + 1
    const nextLines = oldLines.slice()
    nextLines.splice(startLine, removedLineCount, ...replacement)
    const lineDelta = replacement.length - removedLineCount
    const newLineCount = nextLines.length
    const nextStarts = startsFromLines(nextLines)

    const blocks = this._blocks
    const touchedStart = Math.max(0, startLine - 1)
    const touchedEnd = Math.min(oldLineCount - 1, endLine + 1)

    let first: number
    let lastExcl: number
    if (blocks.length === 0) {
      first = 0
      lastExcl = 0
    } else {
      first = blocks.findIndex((block) => block.endLine > touchedStart)
      if (first === -1) first = blocks.length
      lastExcl = blocks.findIndex((block) => block.startLine > touchedEnd)
      if (lastExcl === -1) lastExcl = blocks.length
      if (lastExcl < first) lastExcl = first

      // Include one neighbour block on each side so merges/splits across
      // blank-line boundaries (e.g. deleting the separator) are handled.
      first = Math.max(0, first - 1)
      lastExcl = Math.min(blocks.length, lastExcl + 1)
      if (first >= blocks.length) first = blocks.length - 1
    }

    let regionStartLine: number
    let regionEndLine: number
    if (blocks.length === 0) {
      regionStartLine = 0
      regionEndLine = oldLineCount
    } else {
      regionStartLine = blocks[first]!.startLine
      regionEndLine = lastExcl > first ? blocks[lastExcl - 1]!.endLine : regionStartLine
      if (first === 0) regionStartLine = 0
      if (lastExcl === blocks.length) regionEndLine = oldLineCount
    }
    regionEndLine = Math.max(regionStartLine, Math.min(regionEndLine, oldLineCount))

    const regionStartNew = Math.min(regionStartLine, newLineCount)
    const regionEndNew = Math.max(
      regionStartNew,
      Math.min(regionEndLine + lineDelta, newLineCount),
    )

    let regionText = ''
    if (regionEndNew > regionStartNew) {
      regionText = nextLines.slice(regionStartNew, regionEndNew).join('\n')
      if (regionEndNew < newLineCount) regionText += '\n'
    }

    const newBlocks = regionText
      ? this.parseBlocks(
          regionText,
          regionStartNew,
          nextLines.slice(regionStartNew, regionEndNew),
        )
      : []
    const trailing = blocks.slice(lastExcl).map((block) => ({
      ...block,
      startLine: block.startLine + lineDelta,
      endLine: block.endLine + lineDelta,
    }))

    this._lines = nextLines
    this._lineStarts = nextStarts
    this._version = version
    this._blocks = [...blocks.slice(0, first), ...newBlocks, ...trailing]

    return {
      start: first,
      deleteCount: lastExcl - first,
      blocks: newBlocks,
      lineDelta,
      version,
      totalLines: newLineCount,
    }
  }

  dispose(): void {
    this.renderer.dispose()
  }

  private parseBlocks(src: string, lineOffset: number, lines: string[] = src.split('\n')): PreviewBlock[] {
    const env: Record<string, unknown> = {}
    const tokens = this.md.parse(src, env)
    const groups = groupTopLevelTokens(tokens)
    const blocks: PreviewBlock[] = []

    for (const group of groups) {
      const map = group.map ?? [0, 0]
      const html = this.md.renderer.render(group.tokens, this.md.options, env)
      const source = lines.slice(map[0], map[1]).join('\n')
      blocks.push({
        id: this.nextId++,
        startLine: map[0] + lineOffset,
        endLine: map[1] + lineOffset,
        html,
        textLength: visibleTextLength(html),
        source,
      })
    }
    return blocks
  }
}

export function createMarkdownBlockParser(options: MarkdownBlockParserOptions = {}): MarkdownBlockParser {
  return new MarkdownBlockParser(options)
}
