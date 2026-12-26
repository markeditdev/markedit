# @markedits/plugin-highlight

基于 Shiki 的代码高亮插件，面向大文档做了懒加载与双主题处理。

## 特性

- **懒加载、感知视口**：Shiki 与语言语法只在代码块进入视口时通过 `ctx.whenVisible` 动态导入；视口外的块不会提前高亮，且保持 Worker 渲染路径。
- **双主题**：输出 `vitesse-light` / `vitesse-dark` 两套 `--shiki-light` / `--shiki-dark` CSS 变量，切换 markedit 主题时只改 CSS 变量，无需重新高亮。
- **按需语言**：内置约 30 个常见语言别名（`ts`、`tsx`、`js`、`python`、`go`、`rust`、`bash`、`json`、`vue`、`sql` 等），按语言动态 `import('@shikijs/langs/<lang>')`。
- **低层 markdown-it 集成**：`createMarkdownItHighlightPlugin(highlighter)` 基于 `@shikijs/markdown-it/core` 的 `fromHighlighter`；`setupMarkdownItAsyncHighlight(md)` 适配 `markdown-it-async`。

## 安装

```bash
npm install @markedits/markedit @markedits/plugin-highlight
```

`shiki`、`@shikijs/markdown-it` 与 `markdown-it-async` 是插件的依赖；`@markedits/markedit` 与 `markdown-it` 是 peer 依赖。

## 用法（推荐：懒加载 + Worker 兼容）

```vue
<script setup lang="ts">
import { MarkdownEditor } from '@markedits/markedit'
import { highlightPlugin } from '@markedits/plugin-highlight'
import '@markedits/markedit/style.css'

const plugins = [highlightPlugin()]
</script>

<template>
  <MarkdownEditor v-model="markdown" :plugins="plugins" />
</template>
```

## 选项

| 选项 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `maxLength` | `number` | `100000` | 超过该长度的代码块跳过高亮 |
| `defaultLanguage` | `string` | — | 未写 info string 的围栏代码块使用的语言 |
| `preload` | `string[]` | — | 预加载语言列表（预留） |

## 导出

```ts
import { highlightToHtml, resolveLanguage } from '@markedits/plugin-highlight'

resolveLanguage('ts') // 'typescript'
await highlightToHtml('const x = 1', 'ts') // 带 vitesse-light / vitesse-dark 变量的 Shiki HTML
```

| 导出 | 说明 |
| --- | --- |
| `highlightPlugin(options?)` | 创建懒加载高亮插件 |
| `highlightToHtml(code, language?)` | 使用共享高亮器渲染单段代码 |
| `resolveLanguage(input)` | 把围栏语言/别名解析为 Shiki 语言 id |
| `parseLanguageFromClassName(className)` | 从 `language-xxx` 类名提取语言 |
| `getHighlighter()` | 获取/创建共享高亮器单例（`shiki/core` + JavaScript 正则引擎） |
| `injectHighlightStyles()` | 注入一次双主题高亮样式 |
| `createMarkdownItHighlightPlugin(highlighter, options?)` | 基于 `fromHighlighter` 的同步 markdown-it 插件（会回退主线程引擎） |
| `setupMarkdownItAsyncHighlight(md, options?)` | 为 `markdown-it-async` 配置异步高亮 |
| `HIGHLIGHT_THEME_LIGHT` / `HIGHLIGHT_THEME_DARK` | 默认主题名常量 |

### 体积敏感场景

插件内部只使用 `shiki/core`、`shiki/engine/javascript`、`@shikijs/themes/*` 与单个 `@shikijs/langs/*` 的按需动态导入，不会引入完整 Shiki 包。也可以在应用里自行组合 `shiki/core` 的 `createHighlighterCore` 与 `@shikijs/markdown-it/core` 控制完整体积。

### 低层 markdown-it 模式

仅当静态 HTML 必须已经包含高亮结果时使用（因为声明了 `setupMarkdownIt`，预览会切到主线程引擎）：

```ts
import { createMarkdownItHighlightPlugin, getHighlighter } from '@markedits/plugin-highlight'

const highlighter = await getHighlighter()
const plugins = [createMarkdownItHighlightPlugin(highlighter)]
```

异步 markdown-it 管线：

```ts
import { setupMarkdownItAsyncHighlight } from '@markedits/plugin-highlight'

await setupMarkdownItAsyncHighlight(mdAsync)
```
