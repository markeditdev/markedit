# markedit

[![CI](https://github.com/markeditdev/markedit/actions/workflows/ci.yml/badge.svg)](https://github.com/markeditdev/markedit/actions/workflows/ci.yml)
[![Deploy Docs](https://github.com/markeditdev/markedit/actions/workflows/deploy-docs.yml/badge.svg)](https://github.com/markeditdev/markedit/actions/workflows/deploy-docs.yml)
[![npm @markedits/markedit](https://img.shields.io/npm/v/@markedits/markedit.svg)](https://www.npmjs.com/package/@markedits/markedit)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Vue 3 Markdown editor built on **CodeMirror 6**, **markdown-it**, **Pinia** and **CSS variables**.  
定位：轻量、Vue 3 原生、可插拔、面向大文件场景。

> 当前进度：**第四阶段（工程化）已完成**。Vitest 覆盖率超过 80%，Playwright E2E、ESLint、tsup 构建、GitHub Actions（Node 20 / 22 矩阵与 E2E）、VitePress 文档站与 GitHub Pages 部署、Changesets 发版流程均已就绪。

## 特性

- **实时预览 + 双向滚动同步**：CodeMirror 6 编辑区与虚拟化预览区同步滚动，编辑结果以增量补丁更新。
- **大文件不卡顿**：块级增量解析、Web Worker 解析渲染、预览区虚拟滚动、视口外懒加载；10,000 行文档输入延迟中位数约 26 ms，且视口始终只渲染约 14 个块。
- **完全解耦的预览**：`MdPreview` 可独立导出使用，支持响应式 `source`、编辑器增量编辑通道或 Pinia store，未安装 Pinia 也能工作。
- **独立插件生态**：GFM、Shiki 高亮、KaTeX 公式、Mermaid 图表、拖拽/粘贴上传、目录均为独立 npm 包（`@markedits/plugin-*`），ESM + CJS + 类型声明，Tree-shaking 友好。
- **CSS 变量主题**：亮 / 暗两套 `--mk-*` 变量，支持 `light` / `dark` / `auto` 运行时切换与持久化。
- **Composables 驱动**：`useEditor`、`usePreview`、`useToolbar`、`useShortcuts`、`useTheme`、`useScrollSync` 等逻辑全部抽离，组件只做视图。
- **可扩展插件契约**：`MarkeditPlugin` 提供 `setupMarkdownIt`、`transformHtml`、`onBlocksChange`、`onBlockMount`（含 `whenVisible`）、`editorExtensions`、`dispose` 钩子。
- **完整工程化**：Vitest 单元测试与覆盖率、Playwright E2E、tsup 打包、ESLint、VitePress 文档站、GitHub Actions 与 Changesets。

## 文档

完整文档位于 [`docs/`](docs/)（VitePress），已部署到 GitHub Pages：<https://markeditdev.github.io/markedit/>。提交到 `main` 后由 [`.github/workflows/deploy-docs.yml`](.github/workflows/deploy-docs.yml) 自动构建并部署：

- 指南：[快速上手](docs/guide/getting-started.md)、[编辑器与独立预览](docs/guide/editor.md)、[主题](docs/guide/theming.md)、[工具栏与快捷键](docs/guide/toolbar-shortcuts.md)、[性能与大文件](docs/guide/performance.md)、[插件系统](docs/guide/plugins.md)
- 插件：[插件总览](docs/plugins/index.md) 与六个插件页面
- 参考：[Composables](docs/api/composables.md)、[Pinia Store](docs/api/store.md)、[贡献指南](docs/contributing.md)

本地预览文档站：

```bash
npm run docs:dev      # http://localhost:5173/markedit/
npm run docs:build    # 输出到 docs/.vitepress/dist
```

## 快速开始

### 在项目中使用

环境要求：Node.js >= 20.19、Vue >= 3.4、Pinia ^2.1 或 ^3。

```bash
npm install @markedits/markedit pinia vue
```

```ts
// main.ts
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'

createApp(App).use(createPinia()).mount('#app')
```

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { MarkdownEditor } from '@markedits/markedit'
import '@markedits/markedit/style.css'
import { gfmPlugin } from '@markedits/plugin-gfm'
import { highlightPlugin } from '@markedits/plugin-highlight'

const markdown = ref('# Hello markedit')
const plugins = [gfmPlugin(), highlightPlugin()]
</script>

<template>
  <MarkdownEditor v-model="markdown" :plugins="plugins" height="640px" />
</template>
```

不需要编辑器时可以只渲染预览：

```vue
<script setup lang="ts">
import { MdPreview } from '@markedits/markedit'
import '@markedits/markedit/style.css'
</script>

<template>
  <MdPreview source="# 只需要渲染预览" theme="dark" />
</template>
```

### 参与开发

```bash
npm install
npm run dev      # 启动 playground: http://127.0.0.1:5173
```

其他脚本：

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 启动 playground 开发服务器 |
| `npm run lint` | ESLint 检查全仓库（flat config） |
| `npm run typecheck` | 对 `markedit` 与 playground 执行 `vue-tsc --noEmit`（需先构建插件类型） |
| `npm run typecheck:plugins` | 对六个插件包依次执行类型检查 |
| `npm test` | 运行 Vitest 单元测试（24 个测试文件 / 164 个测试） |
| `npm run test:coverage` | 运行单元测试并生成 v8 覆盖率报告（阈值 80%） |
| `npm run test:e2e` | 运行 Playwright E2E（自动探测本机 Edge / Chrome，或通过 `PLAYWRIGHT_CHROMIUM_EXECUTABLE` 指定） |
| `npm run build` | 构建主包、六个插件包与 playground |
| `npm run build:lib` | 只构建 `packages/markedit`（ESM + CJS + `.d.ts` + `style.css`） |
| `npm run build:plugins` | 依次构建六个插件包（tsup，ESM + CJS + `.d.ts`） |
| `npm run benchmark` | 用 `playwright-core` 驱动 Edge 测量 1K/5K/10K 行文档的首次渲染与输入延迟（需先启动 `npm run dev`） |
| `npm run docs:dev` / `docs:build` / `docs:preview` | VitePress 文档站开发 / 构建 / 预览 |
| `npm run changeset` | 创建 Changeset 版本说明 |
| `npm run version` | 按 Changeset 更新各包版本号与 CHANGELOG |
| `npm run release` | 构建全部包后执行 `changeset publish` |
| `npm run preview` | 预览 playground 生产构建 |

## 目录结构

```
packages/markedit/               主包（npm 包名：@markedits/markedit，scope @markedits）
  src/
    components/
      MarkdownEditor.vue         完整编辑器：工具栏 + 编辑区 + 预览区，提供增量编辑通道
      MdPreview.vue              独立预览组件（虚拟滚动），可脱离编辑器单独使用
      PreviewBlock.vue           单个预览块：绝对定位、ResizeObserver 测高、插件挂载
      MarkdownToolbar.vue        纯视图工具栏：SVG 图标、tooltip + 快捷键、激活态
    composables/
      useEditor.ts               CodeMirror 6 生命周期、双向同步、把变更归纳为 DocumentEdit
      usePreview.ts              引擎驱动：init / 增量 patch / 版本校验与 resync / 主线程 transformHtml
      useVirtualBlocks.ts        块级虚拟滚动：高度缓存、二分查找、锚点补偿、行号定位
      useToolbar.ts              声明式工具栏动作、编辑命令映射与 detectActiveActions
      useShortcuts.ts            编辑器内 Mod 系列快捷键（忽略 IME 组合态）
      useTheme.ts                light / dark / auto，运行时切换并持久化
      useScrollSync.ts           编辑区 ↔ 预览区双向比例滚动同步
    core/
      blockParser.ts             块级增量解析器（MarkdownBlockParser），记录每块 source
      previewEngine.ts           引擎工厂：Worker 优先，必要时回退主线程
      renderer.ts                与 Vue 解耦的 markdown-it 渲染器
      editorSetup.ts             CodeMirror 6 基础扩展、Markdown 高亮、主题
      commands.ts                格式化命令（包裹选区、切换行前缀、插入块）
      keys.ts                    provide/inject 键（EditChannelKey、PreviewRootKey）
      visibility.ts              IntersectionObserver 可见性工具（whenVisible）
    worker/
      protocol.ts                Worker 消息协议类型（init / edit / patch / resync）
      renderWorker.ts            渲染 Worker：持有文档与块列表，执行增量解析
    stores/                      Pinia store（文档、主题、同步开关、增量字数统计）
    styles/                      tokens.css（CSS 变量主题）、preview.css、index.css
    types.ts                     MarkeditPlugin / PreviewContext / PreviewBlock 等公共类型
packages/plugin-gfm/             @markedits/plugin-gfm        任务列表（markdown-it-task-lists）
packages/plugin-highlight/       @markedits/plugin-highlight  Shiki 代码高亮（双主题、按需加载）
packages/plugin-math/            @markedits/plugin-math       KaTeX 数学公式
packages/plugin-mermaid/         @markedits/plugin-mermaid    Mermaid 图表（检测到才动态 import）
packages/plugin-upload/          @markedits/plugin-upload     拖拽 / 粘贴上传、进度条、XHR 进度与 CORS
packages/plugin-toc/             @markedits/plugin-toc        目录生成、滚动高亮与跳转
scripts/
  benchmark.mjs                  性能基准脚本（首次渲染 + 输入延迟）
playground/                      演示应用（Vite），通过 alias 直接引用主包与插件源码
  public/demo-image.svg          示例图片
  src/
    App.vue                      顶部栏（插件开关、目录、文档规模、Worker、主题）+ 目录侧栏
    sample.ts                    覆盖全部插件的示例文档
    generate.ts                  确定性压测文档生成器
    plugins/demoUpload.ts        演示上传处理器（模拟进度，真实项目换 createXhrUploader）
    plugins/externalLinks.ts     演示 onBlockMount 插件：外链新窗口打开
.changeset/                      Changesets 配置（public access，独立版本号）
docs/                            VitePress 文档站（指南、插件、API、贡献指南），部署到 GitHub Pages
e2e/                             Playwright E2E 测试（输入、预览、主题切换、插件懒加载与开关）
.github/workflows/               CI（Node 20/22 矩阵 + E2E）与文档站 Pages 部署
eslint.config.js                 ESLint flat config
playwright.config.ts             Playwright 配置（自动探测本机 Edge / Chrome）
vitest.config.ts                 Vitest 与 v8 覆盖率配置（阈值 80%）
LICENSE / CONTRIBUTING.md        MIT 许可证与贡献指南
```

playground 支持 URL 参数：`?lines=1000|5000|10000`、`?worker=0`、`?plugins=none`（关闭全部插件，便于对比基准）。

## 使用方式

### 完整编辑器

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { MarkdownEditor } from '@markedits/markedit'
import '@markedits/markedit/style.css'

const markdown = ref('# Hello markedit')
</script>

<template>
  <MarkdownEditor v-model="markdown" height="640px" />
</template>
```

应用入口需要安装 Pinia：

```ts
createApp(App).use(createPinia()).mount('#app')
```

`MarkdownEditor` 的 props：

| prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `modelValue` | `string` | — | Markdown 内容，支持 `v-model` |
| `plugins` | `MarkeditPlugin[]` | `[]` | 插件列表，按需传入 |
| `theme` | `'light' \| 'dark' \| 'auto'` | store 中的值 | 受控主题，不传则跟随 store |
| `height` | `string` | `'640px'` | 容器高度 |
| `placeholder` | `string` | `'Start writing Markdown…'` | 空状态占位文案 |
| `toolbar` | `boolean` | `true` | 是否显示工具栏 |
| `scrollSync` | `boolean` | `true` | 是否开启双向滚动同步 |
| `readOnly` | `boolean` | `false` | 只读模式 |
| `worker` | `boolean` | `true` | 是否在 Web Worker 中解析渲染；`false` 强制主线程增量引擎 |

事件：`update:modelValue`、`change`、`save`（`Ctrl/⌘ + S` 触发）。  
暴露方法（模板 ref）：`focus()`、`getView()`、`getValue()`、`setValue(value)`、`scrollPreviewToLine(line)`。

### 独立预览区

```vue
<script setup lang="ts">
import { MdPreview } from '@markedits/markedit'
import '@markedits/markedit/style.css'
</script>

<template>
  <MdPreview source="# 只需要渲染预览" theme="dark" />
</template>
```

不传 `source` 时优先使用编辑器 provide 的增量编辑通道，否则读取 Pinia store 中的 `markdown`；即使宿主应用没有安装 Pinia，独立预览也能工作。

`MdPreview` 的 props：

| prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `source` | `string` | — | 完整 Markdown 源；不传则使用编辑通道或 store |
| `plugins` | `MarkeditPlugin[]` | `[]` | 插件列表 |
| `theme` | `'light' \| 'dark' \| 'auto'` | 继承 | 覆盖局部主题 |
| `worker` | `boolean` | `true` | 是否使用 Web Worker |
| `overscan` | `number` | `400` | 视口上下额外渲染的像素范围 |

暴露方法：`getElement()`、`scrollTo(top)`、`scrollToSourceLine(line)`。

### 插件组合

每个插件都是独立 npm 包，按需安装与引入；未引入的插件不会进入产物（`sideEffects: false`，tsup 开启 `treeshake`）：

```bash
npm install @markedits/markedit @markedits/plugin-gfm @markedits/plugin-highlight \
  @markedits/plugin-math @markedits/plugin-mermaid @markedits/plugin-upload @markedits/plugin-toc
```

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { MarkdownEditor } from '@markedits/markedit'
import '@markedits/markedit/style.css'
import 'katex/dist/katex.min.css'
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

const markdown = ref('# Hello plugins')
const activeHeading = toc.activeId
const items = toc.items
</script>

<template>
  <MarkdownEditor v-model="markdown" :plugins="plugins" height="100%" />
</template>
```

## 插件一览

| 包 | 功能 | 加载 / 渲染特点 | 文档 |
| --- | --- | --- | --- |
| `@markedits/plugin-gfm` | GFM 任务列表；表格与删除线沿用 markdown-it 内置能力，不重复安装解析规则 | `transformHtml` 仅对包含 `[ ]` / `[x]` 的块用 `markdown-it-task-lists` 重渲染，保持 Worker 模式 | [README](packages/plugin-gfm/README.md) |
| `@markedits/plugin-highlight` | Shiki 代码高亮，`vitesse-light` / `vitesse-dark` 双主题，主题切换只改 CSS 变量 | `onBlockMount` + `whenVisible`，视口外不高亮；语言包通过 `@shikijs/langs/<lang>` 动态加载 | [README](packages/plugin-highlight/README.md) |
| `@markedits/plugin-math` | KaTeX `$...$` 行内与 `$$...$$` 块级公式，支持转义与价格数字跳过 | `onBlockMount` + `whenVisible`，仅可见块动态 `import('katex')` | [README](packages/plugin-math/README.md) |
| `@markedits/plugin-mermaid` | 将 ` ```mermaid ` 代码块渲染为 SVG，失败时显示错误信息 | 只有检测到 mermaid 代码块才动态 `import('mermaid')`，且等块可见后渲染 | [README](packages/plugin-mermaid/README.md) |
| `@markedits/plugin-upload` | 拖拽 / 粘贴上传，编辑器内进度条、取消、插入 Markdown | `editorExtensions` 注入 CodeMirror 扩展；`createXhrUploader` 支持进度、超时、`withCredentials` 与 CORS 错误提示 | [README](packages/plugin-upload/README.md) |
| `@markedits/plugin-toc` | 根据标题生成响应式目录，滚动高亮当前标题，点击跳转到未挂载的虚拟块 | `onBlocksChange` + `onPreviewScroll` + `getLineTop` / `scrollToLine`，与虚拟滚动联动 | [README](packages/plugin-toc/README.md) |

### 各插件要点

**GFM**

- 表格与删除线是 `markdown-it` 默认 preset 自带，`plugin-gfm` 不重复 `.use()` 表格/删除线插件。
- 任务列表使用 `markdown-it-task-lists`，并且只在 `source` 命中任务项正则时重渲染，普通列表块零开销。
- 通过 `transformHtml` 在主线程后处理，因此仍可使用 Worker 引擎。

**Highlight**

- 默认懒加载模式：`highlightPlugin()` 的 `onBlockMount` 对每个 `<pre><code>` 等其进入视口后调用 Shiki，已高亮或被移除的节点会被跳过。
- 高亮器单例通过 `shiki/core` 的 `createHighlighterCore` + `createJavaScriptRegexEngine` 创建，主题 `@shikijs/themes/vitesse-light|vitesse-dark` 动态导入；语言别名表覆盖 30 种常用语言（`ts`、`py`、`bash`、`rust` 等）。
- 低层导出：`createMarkdownItHighlightPlugin(highlighter, options)`（基于 `@shikijs/markdown-it/core` 的 `fromHighlighter`，同步接管 markdown-it 的 `highlight` 钩子）与 `setupMarkdownItAsyncHighlight(md, options)`（配合 `markdown-it-async` 的 `fromAsyncCodeToHtml`）；体积敏感场景可直接依赖 `@shikijs/markdown-it/core` + `shiki/core`。
- 输出使用 `defaultColor: false` 双主题 CSS 变量，插件注入的样式会在 `[data-markedit-theme='dark']` 下自动切换暗色配色。

**Math**

- 使用 KaTeX 渲染 `$...$` 与 `$$...$$`，遵守「分隔符内侧不贴空格、不跨行、支持转义」的规则，避免把 `$ 5` 当公式。
- 只替换文本节点，不碰 `code` / `pre` / `kbd` 等标签与已渲染的 `.katex` 节点；渲染失败默认保留原文。
- 需要宿主应用引入一次 `import 'katex/dist/katex.min.css'`。

**Mermaid**

- 默认 `theme: 'auto'` 跟随当前亮暗主题；`securityLevel` 默认 `'strict'`。
- `findMermaidBlocks(root)`、`isMermaidClassName(className)` 可用于自定义检测逻辑。

**Upload**

- `uploadPlugin({ onUpload })` 只负责交互（dragover / drop / paste）、进度微件与插入 Markdown；真正的网络请求由 `onUpload` 决定。
- `createXhrUploader({ url, fieldName, headers, withCredentials, timeout, parseResponse })` 使用 `XMLHttpRequest` 提供上传进度（`upload.onprogress`）与 `AbortSignal` 取消；非 2xx、网络错误、CORS 拦截都会以明确错误抛出。
- 服务器需要允许跨域：`Access-Control-Allow-Origin`、`Access-Control-Allow-Headers`（自定义头时）、`Access-Control-Allow-Credentials`（`withCredentials: true` 时，且 origin 不能为 `*`）。
- `buildUploadMarkdown(file, result, 'auto' | 'image' | 'link' | (file, result) => string)` 可独立用于自定义插入格式；`insert` 也支持传入函数返回任意片段。
- 演示用 `playground/src/plugins/demoUpload.ts` 模拟进度并返回 `blob:` 图片地址；生产环境请替换为 `createXhrUploader` 或自己的 fetch 上传函数。

**TOC**

- `createTocPlugin({ levels, idPrefix, scrollOffset })` 返回带响应式状态（`items`、`activeId`）与 `scrollTo(id)` 的插件对象；插件可以传入 `MarkdownEditor` 的 `plugins` 并同时在宿主侧渲染目录 UI。
- 目录项记录标题级别、文本和源码行号；点击目录时通过 `PreviewContext.scrollToLine` 直接跳到虚拟列表中的对应块，即使该块当前未挂载。
- 预览滚动时通过 `onPreviewScroll` + `getLineTop` 计算当前激活标题，渐变阈值由 `scrollOffset` 控制。

## 性能与大文件

第二阶段围绕「10MB Markdown 不卡顿」做了四件事，全部内置在主包 `markedit` 中：

1. **块级增量解析**：`MarkdownBlockParser` 把文档拆成顶层块（标题、段落、列表、表格、代码块等），每块记录源码行范围、渲染 HTML 与原始 `source`。编辑时根据 `DocumentEdit` 只重解析受影响块及其相邻块（处理合并/拆分），尾部块只做行号平移，返回 `BlockPatch`。
2. **Web Worker 渲染**：解析与 HTML 生成在 `renderWorker` 中执行，主线程只接收 patch 并更新 Vue 响应式块列表。编辑通道 `EditChannel` 采用「快照 + 增量编辑」协议，每次按键不再传输整篇文档。只有声明了 `setupMarkdownIt` 的插件会强制预览回退到主线程 markdown-it；`transformHtml` 在引擎之后于主线程按块执行，不会让 Worker 失效。
3. **预览区虚拟滚动**：`useVirtualBlocks` 只渲染视口内及上下 overscan 范围的块；块高度由 `ResizeObserver` 实测并按块 id 缓存，未测量时按源码行数/文本长度估算；高度变化时做滚动锚点补偿，避免跳动。
4. **懒加载钩子**：插件通过 `onBlockMount(el, block, ctx)` 挂载时可按需初始化，用 `ctx.whenVisible(cb)` 延迟到块真正进入视口再执行；Shiki 高亮、KaTeX 公式与 Mermaid 图表都建立在它之上，Mermaid 更进一步做到「没有图表代码块就不加载 mermaid 运行时」。

### 基准测试

```bash
npm run dev          # 终端 A：启动 playground
npm run benchmark    # 终端 B：驱动 Edge 无头模式跑 1K / 5K / 10K 行
```

脚本（`scripts/benchmark.mjs`）通过 `playwright-core` 启动本机 Edge，打开 `/?lines=N` 生成确定性文档，记录：

- **首次渲染**：从页面时间原点到预览首次出现非空块（`data-rendered-blocks > 0`）的时间；
- **输入延迟**：在文档开头连续键入字符，从 `keydown` 到预览 DOM 反映该次编辑的耗时（取 25 次的中位数与 p95）。

环境：Windows 10 / Microsoft Edge 无头模式 / Vite 开发服务器 / `worker` 模式，视口 1440×900，playground 默认开启全部插件与目录侧栏（目录列表为虚拟滚动）：

| 文档规模 | 首次渲染 | 输入延迟（中位数） | 输入延迟（p95） | 视口渲染块 / 总块数 |
| ---: | ---: | ---: | ---: | ---: |
| 1,000 行 | 1376.8 ms | 23.4 ms | 27.7 ms | 14 / 338 |
| 5,000 行 | 1067.9 ms | 29.4 ms | 48.4 ms | 14 / 1688 |
| 10,000 行 | 1381.2 ms | 26.4 ms | 34.3 ms | 14 / 3374 |

首次渲染包含 Vite 开发模式模块加载，受 HMR 缓存与首次编译影响会有明显波动；输入延迟基本不随文档规模增长，总块数从 338 增至 3374 时始终只渲染约 14 个块。加上 `?plugins=none` 可测量不含插件开销的主包基线（约 22 ms 中位输入延迟）。可通过环境变量覆盖参数：`BENCH_SIZES=1000,5000,10000`、`BENCH_KEYS=25`、`BENCH_WORKER=0`（对比主线程引擎）、`BENCH_URL`、`EDGE_PATH`。

### 与同类项目对比

下表按公开定位与能力维度对比，而非在同一台机器上逐项跑分。不同项目在默认配置、内置插件、主题与示例文档上的差异很大，建议在相同文档、相同浏览器与相同插件集合下自行实测；markedit 仓库内置 `scripts/benchmark.mjs` 可直接复现上表数据。

| 维度 | markedit | Vditor | Bytemd | md-editor-v3 |
| --- | --- | --- | --- | --- |
| 编辑器内核 | CodeMirror 6 | 自研 contenteditable / 多模式（wysiwyg、ir、sv） | CodeMirror 6 | CodeMirror 6 / Monaco（按需） |
| 解析器 | markdown-it | 自研 Lute | remark / rehype 生态 | markdown-it |
| 预览侧渲染 | Web Worker + 块级增量解析 | 主线程（Lute WASM） | 主线程 | 主线程 |
| 大文档策略 | 块级增量 + 预览虚拟滚动 + 实测高度锚点 | 依赖 Lute 性能 | 无内置虚拟滚动 | 无内置块级虚拟滚动 |
| 插件模型 | 独立 npm 包、按需引入、Tree-shaking | 内置多模式与扩展 API | 插件函数 / 组件扩展 | 内置扩展与工具栏配置 |
| 高亮 / 公式 / 图表 | 独立插件：Shiki / KaTeX / Mermaid，视口懒加载 | 内置，按配置启用 | 依赖 remark / rehype 插件 | 内置或依赖外部扩展 |
| 主题 | CSS 变量，亮 / 暗 / auto 运行时切换 | 多套内置主题 | 主题 API | 多主题与 CSS 变量 |
| 框架耦合 | Vue 3（`MdPreview` 可独立使用） | 框架无关 | React | Vue 3 |
| 包体积控制 | 每功能独立包，`sideEffects: false`，重依赖动态 `import()` | 单包内置多模式 | 按插件引入 | 单包 + 按需引入语言 / 主题 |

markedit 在对比中的差异化重点：

- **Worker 渲染路径**：解析不占用主线程，插件通过 `transformHtml` 与 `onBlockMount` 保持兼容；
- **大文档输入延迟稳定**：块级增量解析 + 虚拟滚动，输入延迟与总块数基本无关（10,000 行约 26 ms 中位数）；
- **真正的按需加载**：Shiki 语言包、KaTeX、Mermaid 都只在可见块上动态加载，Mermaid 检测到代码块才加载运行时；
- **独立发布的插件包**：每个插件独立版本、独立 README 与单元测试，未使用的插件不会进入产物。

### 增量解析的边界

- 增量重解析以块为单位，引用式链接（`[text][ref]`）的定义如果与引用不在同一个局部重解析区域，编辑后可能暂时无法解析；需要严格跨块引用时可在文档稳定后调用 `usePreview().resync()` 触发全量重解析。
- 块 HTML 变化会导致该块重新生成 id，旧高度缓存自动丢弃并重新测量。
- 插件列表变化时 `MdPreview` 会重新挂载视口内的块，确保被 `onBlockMount` 就地修改过的 DOM（Shiki / KaTeX / Mermaid）按新的插件集合重新水合。

### 主题

主题全部由 `--mk-*` CSS 变量驱动，挂在 `data-markedit-theme="light|dark"` 属性上：

```ts
import { useTheme } from '@markedits/markedit'

const { mode, resolved, setMode, toggle } = useTheme()
setMode('auto')   // 'light' | 'dark' | 'auto'，会写入 localStorage
toggle()          // 在 light / dark 之间切换
```

`useTheme({ target, mode })` 支持指定挂载属性的元素与受控模式。

### 快捷键

`Mod` = Windows/Linux 的 `Ctrl`，macOS 的 `⌘`。仅在编辑区聚焦时生效：

| 快捷键 | 动作 |
| --- | --- |
| `Mod+B` / `Mod+I` | 加粗 / 斜体 |
| `Mod+Shift+X` | 删除线 |
| `Mod+`` ` `` | 行内代码 |
| `Mod+K` | 插入链接（自动选中 `https://`） |
| `Mod+Shift+C` | 代码块 |
| `Mod+S` | 触发 `save` 事件并阻止浏览器保存页面 |

### 工具栏

`MarkdownToolbar` 只做视图：按钮使用内联 SVG 图标，hover / focus 时通过 CSS tooltip 显示动作名与格式化后的快捷键（`<kbd>`），并按 `ToolbarGroup` 分组、以分隔线区分。

`useToolbar(editor)` 返回 `{ actions, groups, active, execute }`：

- `active` 是 `Ref<Set<ToolbarActionId>>`，由 `detectActiveActions(state)` 根据当前选区与所在行推导：标题级别、引用、无序/有序列表、代码块、加粗、斜体、删除线与行内代码；
- `MarkdownToolbar` 接收 `active` 与 `disabled`，为按钮设置 `aria-pressed`、激活态样式与 `data-action` 属性，方便自定义样式与测试；
- 通过 `useToolbar(editor).execute(actionId)` 或工具栏 `execute` 事件触发对应 CodeMirror 命令。

playground 顶部栏在工具栏之外提供：文档规模切换（Sample / 1K / 5K / 10K）、目录开关、Plugins 开关面板（逐个启用/停用七个插件）、Worker 切换与 Light / Dark / Auto 主题切换，以及底部状态栏的引擎模式与块数指示。

## 插件系统

每个功能都是独立的 `MarkeditPlugin`，按需传入 `plugins`，未传入的插件不会被打包：

```ts
interface MarkeditPlugin {
  name: string
  /** 在主线程 markdown-it 实例上注册规则；声明后预览会回退到主线程引擎。 */
  setupMarkdownIt?: (md: MarkdownIt) => void
  /** 引擎产出块 HTML 后逐块执行（Worker / 主线程引擎均生效）。 */
  transformHtml?: (html: string, markdown: string, block?: PreviewBlock) => string
  /** 块列表变化时调用（初始化、增量补丁、插件切换），可用于生成目录等派生数据。 */
  onBlocksChange?: (blocks: readonly PreviewBlock[], ctx: PreviewContext) => void
  /** 块挂载到 DOM 时调用（Worker / 主线程模式均生效），返回清理函数。 */
  onBlockMount?: (
    el: HTMLElement,
    block: PreviewBlock,
    ctx: BlockMountContext,
  ) => void | (() => void)
  editorExtensions?: () => Extension | Extension[]
  dispose?: () => void
}

interface PreviewContext {
  /** 预览滚动容器（虚拟列表 root）。 */
  previewRoot: HTMLElement | null
  /** 当前块列表。 */
  getBlocks: () => readonly PreviewBlock[]
  /** 滚动预览使指定源码行附近的块出现在顶部。 */
  scrollToLine: (line: number) => void
  /** 指定源码行所在块的近似顶部偏移（px）。 */
  getLineTop: (line: number) => number
  /** 订阅预览滚动事件（节流后的 scrollTop/scrollHeight/clientHeight）。 */
  onPreviewScroll: (listener: (metrics: ScrollMetrics) => void) => () => void
}

interface BlockMountContext extends PreviewContext {
  theme: ResolvedTheme
  /** 块进入预览视口时执行一次 `cb`（可以是异步函数），返回取消监听的函数。 */
  whenVisible: (cb: () => void | Promise<void>) => () => void
}
```

`MdPreview` 会通过 `provide(PreviewRootKey)` 注入 `PreviewContext`，因此插件既可以在 `onBlocksChange` 里拿到 ctx（如 TOC 插件），也可以在 `onBlockMount` 的第三个参数里直接使用 `whenVisible`、`theme`、`scrollToLine` 等能力。

示例（见 `playground/src/plugins/externalLinks.ts`）：给所有外部链接加上 `target="_blank"` 与 `rel`。使用 `onBlockMount` 后无需回退主线程，Worker 模式下同样生效：

```ts
const plugins = [
  {
    name: 'external-links',
    onBlockMount(el) {
      el.querySelectorAll('a[href]').forEach((link) => {
        if (/^https?:\/\//i.test(link.getAttribute('href') ?? '')) {
          link.setAttribute('target', '_blank')
          link.setAttribute('rel', 'noopener noreferrer')
        }
      })
    },
  },
]
```

渲染器 `createMarkdownRenderer(plugins)` 与 Vue 解耦；块解析器 `createMarkdownBlockParser()`、预览引擎 `createPreviewEngine()`、虚拟列表 `useVirtualBlocks()` 与可见性工具 `observeVisibility()` 均可独立导入使用。

## 发布

所有包共享同一 monorepo，但版本号彼此独立，由 Changesets 管理。每个包的 `package.json` 均配置：

- `exports`：`.` 下同时提供 `types`、`import`（ESM）与 `require`（CJS），并导出 `./package.json`；
- `main` / `module` / `types` 三字段兼容旧解析器；
- `files` 只发布 `dist`、`README.md` 与 `LICENSE`，`sideEffects` 为 `false`（主包为 CSS 例外）；
- 插件以 `peerDependencies` 声明 `@markedits/markedit: ">=0.1.1 <1.0.0"`（不写死版本），并对用到的 CodeMirror / Vue / markdown-it 声明所需 peer 范围；
- 所有包（主包 `@markedits/markedit` 与 `@markedits/plugin-*`）的 `publishConfig.access` 均为 `public`。

发布流程：

```bash
# 1. 创建变更说明（选择本次变更的包与 bump 级别）
npm run changeset

# 2. 更新版本号与各包 CHANGELOG
npm run version

# 3. 构建主包、插件包与 playground
npm run build

# 4. 发布（Changesets 会自动发布所有有变更的包）
npm run release
# 也可以手动逐包发布（均已在 publishConfig 中声明 public）：
npm publish -w @markedits/markedit --access public
npm publish -w @markedits/plugin-gfm --access public
npm publish -w @markedits/plugin-highlight --access public
npm publish -w @markedits/plugin-math --access public
npm publish -w @markedits/plugin-mermaid --access public
npm publish -w @markedits/plugin-upload --access public
npm publish -w @markedits/plugin-toc --access public
```

> 说明：npm 以「与现有包 `marked-it` 过于相似」为由拒绝发布无 scope 的 `markedit`，因此主包发布为 `@markedits/markedit`，六个插件发布为 `@markedits/plugin-*`。所有包均在 `@markedits` scope 下并声明了 `publishConfig.access: public`。

## 架构要点

- **单一数据源**：`markdown` 保存在 Pinia store，编辑器更新监听器以增量编辑更新 store 与统计计数，外部修改通过带 `externalSync` 注解的 CodeMirror 事务写入视图，避免双向覆盖。
- **编辑通道与 Worker**：`MarkdownEditor` 把每次 CodeMirror 变更规约为 `{ from, to, insert }` 的 `DocumentEdit`，通过 `EditChannel`（快照 + 版本号订阅）提供给 `MdPreview`；`usePreview` 校验版本连续性，缺口时请求 `resync`。Worker 内持有与主线程一致的块列表与文档行数组，只回传 `BlockPatch`。
- **块级增量解析**：文档按行数组存储（避免每次按键扫描/复制全文），受影响行局部替换后重新计算行偏移；只重解析受影响块及左右相邻块，其余块仅平移行号。store 的字数/行数统计同样只根据替换片段增量更新。
- **目录插件增量缓存**：`@markedits/plugin-toc` 按块缓存标题提取结果，并仅在条目实际变化时更新 `items`；playground 的目录侧栏只渲染虚拟滚动窗口内的条目，大文档目录不会拖慢每次按键。
- **插件执行分层**：块级 `transformHtml` 在引擎返回后于主线程逐块执行（Worker 保持启用）；DOM 相关的懒加载与交互放在 `onBlockMount` 中并用 `whenVisible` 延迟；需要派生全局数据（目录）时用 `onBlocksChange` + `PreviewContext`。
- **虚拟滚动**：绝对定位块 + 总高度占位 + 高度缓存 + 锚点补偿；保留按源码行号查找块顶部与滚动的能力，供目录跳转与滚动同步使用。
- **主题令牌**：所有样式只消费 `--mk-*` 变量，亮暗切换不触发组件重渲染。

## 贡献指南

欢迎提交 issue、插件与 Pull Request。完整约定见 [`CONTRIBUTING.md`](CONTRIBUTING.md) 与[文档站贡献指南](docs/contributing.md)。

```bash
npm install
npm run lint
npm run build               # typecheck 依赖主包与插件的 dist 类型声明
npm run typecheck
npm run typecheck:plugins
npm run test:coverage
npm run test:e2e
npm run docs:build
```

要点：

- 逻辑放入 composables，组件只做视图；编辑器与预览保持解耦；新功能实现为独立 `MarkeditPlugin` 与独立 npm 包。
- 测试：Vitest + happy-dom（各包 `test/` 目录，覆盖率阈值 80%）、Playwright（`e2e/`）。
- 代码风格：不写分号、单引号、2 空格缩进，遵守 `eslint.config.js`。
- 有行为变更的包附带 Changeset；提交信息建议使用 `feat:` / `fix:` / `docs:` / `test:` / `chore:` 前缀。

CI（[`.github/workflows/ci.yml`](.github/workflows/ci.yml)）在 Node 20 / 22 矩阵上执行 `lint`、`build`、`typecheck`、`typecheck:plugins`、`test:coverage`，并单独运行 Playwright E2E 工作。

## 路线图

- [x] 第一阶段：骨架 + 定位（CodeMirror 6、markdown-it、Pinia、Composables、插件契约、CSS 变量主题、双向滚动同步）
- [x] 第二阶段：性能（块级增量解析、Web Worker 渲染、虚拟滚动、`whenVisible` 懒加载钩子、性能基准脚本与结果表格）
- [x] 第三阶段：插件（`@markedits/plugin-gfm`、`plugin-highlight`、`plugin-math`、`plugin-mermaid`、`plugin-upload`、`plugin-toc`，独立包、单测、示例、README 与发布配置）
- [x] 第四阶段：工程化（Vitest 覆盖率 80%+、Playwright E2E、tsup 构建、ESLint、CI 矩阵、VitePress 文档站与 Pages 部署、Changesets 发版流程、README 竞品对比与贡献指南）

## 许可证

[MIT](LICENSE)
