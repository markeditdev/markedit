# 插件总览

markedit 的六个官方插件都是独立 npm 包，按需安装、按需引入，未使用的插件不会进入你的产物。所有插件均提供 ESM + CJS + TypeScript 声明，`sideEffects: false`，并以范围声明 `@markedits/markedit` peer 依赖（`>=0.1.1 <1.0.0`）。

| 包 | 功能 | 是否保持 Worker 模式 | 懒加载策略 |
| --- | --- | --- | --- |
| `@markedits/plugin-gfm` | 任务列表；表格与删除线沿用 markdown-it 内置能力 | 是 | `transformHtml` 仅对含任务项的块重渲染 |
| `@markedits/plugin-highlight` | Shiki 代码高亮，`vitesse-light` / `vitesse-dark` 双主题 | 是 | `onBlockMount` + `whenVisible`；语言包按语言动态加载 |
| `@markedits/plugin-math` | KaTeX `$...$` 与 `$$...$$` 公式 | 是 | `onBlockMount` + `whenVisible` 才 `import('katex')` |
| `@markedits/plugin-mermaid` | Mermaid 代码块渲染为 SVG | 是 | 检测到 mermaid 代码块并可见后才 `import('mermaid')` |
| `@markedits/plugin-upload` | 拖拽 / 粘贴上传、进度微件、插入 Markdown | 是（编辑器扩展） | 上传时按需触发 |
| `@markedits/plugin-toc` | 响应式目录、滚动高亮、跳转到未挂载块 | 是 | 随块列表增量更新 |

## 安装

```bash
npm install @markedits/markedit @markedits/plugin-gfm @markedits/plugin-highlight \
  @markedits/plugin-math @markedits/plugin-mermaid \
  @markedits/plugin-upload @markedits/plugin-toc
```

部分插件需要宿主额外引入样式：

- `@markedits/plugin-math`：需要 `import 'katex/dist/katex.min.css'`；
- `@markedits/plugin-highlight`：插件会自动注入一次高亮样式（双主题 CSS 变量）；
- `@markedits/plugin-gfm` / `mermaid` / `upload` / `toc`：主包基础样式已覆盖。

## 组合使用

```ts
import { gfmPlugin } from '@markedits/plugin-gfm'
import { highlightPlugin } from '@markedits/plugin-highlight'
import { mathPlugin } from '@markedits/plugin-math'
import { mermaidPlugin } from '@markedits/plugin-mermaid'
import { uploadPlugin, createXhrUploader } from '@markedits/plugin-upload'
import { createTocPlugin } from '@markedits/plugin-toc'

const toc = createTocPlugin({ levels: [1, 2, 3] })
const uploader = createXhrUploader({ url: '/api/upload', fieldName: 'file' })

const plugins = [
  gfmPlugin(),
  highlightPlugin(),
  mathPlugin(),
  mermaidPlugin(),
  uploadPlugin({ onUpload: uploader }),
  toc,
]
```

详细配置与导出见各插件页面：

- [GFM 插件](/plugins/gfm)
- [代码高亮插件](/plugins/highlight)
- [数学公式插件](/plugins/math)
- [Mermaid 插件](/plugins/mermaid)
- [上传插件](/plugins/upload)
- [目录插件](/plugins/toc)
