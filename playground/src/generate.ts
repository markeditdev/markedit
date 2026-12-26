const PARAGRAPHS = [
  'Markedit keeps the editor and the preview decoupled, so the preview can be mounted on its own anywhere in a Vue app.',
  'Large documents are split into top-level blocks, and only the blocks touched by an edit are parsed again.',
  'Parsing and rendering run inside a Web Worker while the main thread only applies patches and updates the DOM for blocks inside the viewport.',
  'The preview virtualizes blocks with measured heights, an overscan window and scroll anchoring so scrolling through thousands of nodes stays smooth.',
  '```ts\nconst blocks = parser.applyEdit(edit, version)\nconsole.log(blocks?.blocks.length)\n```',
  '| Feature | Worker | Main thread |\n| --- | --- | --- |\n| Incremental parse | yes | yes |\n| Virtual blocks | yes | yes |\n| Lazy highlight | yes | yes |',
  '> Reference links, tables, task lists and fenced code blocks all become independent blocks that can be patched in isolation.',
  '- [x] Block-level parsing\n- [x] Incremental patches\n- [ ] Plugin ecosystem',
]

/**
 * Generates a deterministic Markdown document of roughly `lines` source lines,
 * used by the playground size switcher and the benchmark script.
 */
export function generateMarkdown(lines: number): string {
  const header = [
    `# Benchmark document (${lines.toLocaleString('en-US')} lines)`,
    '',
    'This document is generated deterministically for performance testing. Type at the start of this paragraph to measure input latency.',
    '',
  ]
  if (lines <= header.length) return header.slice(0, lines).join('\n')

  const out = header.slice()
  const target = lines
  let section = 1
  while (out.length < target) {
    out.push(`## Section ${section}`)
    out.push('')
    for (let i = 0; i < 6 && out.length < target; i += 1) {
      const text = PARAGRAPHS[(section + i) % PARAGRAPHS.length]!
      if (text.startsWith('```')) {
        out.push(...text.split('\n'))
        out.push('')
      } else if (text.startsWith('|')) {
        out.push(...text.split('\n'))
        out.push('')
      } else if (text.startsWith('- ')) {
        out.push(...text.split('\n'))
        out.push('')
      } else if (text.startsWith('> ')) {
        out.push(text)
        out.push('')
      } else {
        out.push(`${text} Item ${section}-${i}.`)
        out.push('')
      }
    }
    section += 1
  }
  return out.slice(0, target).join('\n')
}
