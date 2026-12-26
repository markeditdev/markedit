import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

const plugin = (name: string) =>
  fileURLToPath(new URL(`../packages/plugin-${name}/src/index.ts`, import.meta.url))

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: [
      {
        find: /^@markedits\/markedit$/,
        replacement: fileURLToPath(new URL('../packages/markedit/src/index.ts', import.meta.url)),
      },
      { find: /^@markedits\/plugin-gfm$/, replacement: plugin('gfm') },
      { find: /^@markedits\/plugin-highlight$/, replacement: plugin('highlight') },
      { find: /^@markedits\/plugin-math$/, replacement: plugin('math') },
      { find: /^@markedits\/plugin-mermaid$/, replacement: plugin('mermaid') },
      { find: /^@markedits\/plugin-upload$/, replacement: plugin('upload') },
      { find: /^@markedits\/plugin-toc$/, replacement: plugin('toc') },
    ],
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
})
