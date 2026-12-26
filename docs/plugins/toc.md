# @markedits/plugin-toc

目录（Table of Contents）插件，支持预览滚动高亮与虚拟化跳转。

## 特性

- 从当前预览块生成响应式目录 `items`，随增量解析在标题新增、修改或删除时自动更新。
- 为标题生成唯一、URL 友好的 `id`（重复标题追加 `-1`、`-2`，保留中文）。
- **滚动高亮**：`activeId` 根据预览滚动位置与块偏移计算，即使当前标题块已被虚拟滚动移出 DOM 也能正确定位。
- **任意跳转**：`scrollTo(id)` 通过源码行滚动 API 跳转，目标块尚未挂载也可以直接到达。
- **Worker 兼容**：只使用 `onBlocksChange` 与 `onBlockMount`，不注册 markdown-it 规则。

## 安装

```bash
npm install @markedits/markedit @markedits/plugin-toc
```

## 用法

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { MarkdownEditor } from '@markedits/markedit'
import { createTocPlugin } from '@markedits/plugin-toc'
import '@markedits/markedit/style.css'

const markdown = ref('# Guide\n\n## Install\n\n## Usage')
const toc = createTocPlugin({ levels: [1, 2, 3], scrollOffset: 64 })
const plugins = [toc]
</script>

<template>
  <div class="layout">
    <aside class="toc">
      <button
        v-for="item in toc.items.value"
        :key="item.id"
        :class="['toc-item', `level-${item.level}`, { active: toc.activeId.value === item.id }]"
        @click="toc.scrollTo(item.id)"
      >
        {{ item.text }}
      </button>
    </aside>
    <MarkdownEditor v-model="markdown" :plugins="plugins" />
  </div>
</template>
```

在 `<script setup>` 中顶层 ref 会在模板自动解包，因此也可以直接写 `toc.items`、`toc.activeId`。

## 选项

| 选项 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `levels` | `number[]` | `[1, 2, 3, 4, 5, 6]` | 纳入目录的标题级别 |
| `idPrefix` | `string` | `'markedit-heading-'` | 生成的标题 id 前缀 |
| `scrollOffset` | `number` | `64` | 判定当前激活标题时距顶部的像素偏移 |

## 返回值

`createTocPlugin(options)` 返回 `TocPlugin`，既是 `MarkeditPlugin`，也包含：

| 成员 | 类型 | 说明 |
| --- | --- | --- |
| `items` | `ShallowRef<TocItem[]>` | 目录项列表 |
| `activeId` | `Ref<string>` | 当前激活标题的 id |
| `scrollTo(id)` | `(id: string) => void` | 跳转到指定标题（未知 id 时忽略） |

`TocItem` 为 `{ id: string; level: number; text: string; line: number }`，其中 `line` 为 0 起始源码行号。

## 导出

为了自定义目录 UI，插件还导出底层辅助函数：

```ts
import { extractHeadings, slugifyHeading, stripHtml, decodeHtmlEntities } from '@markedits/plugin-toc'

extractHeadings('<h2>Install</h2>', new Set([1, 2, 3])) // [{ level: 2, text: 'Install', ... }]
slugifyHeading('Hello World') // 'hello-world'
```

| 导出 | 说明 |
| --- | --- |
| `createTocPlugin(options?)` | 创建目录插件 |
| `extractHeadings(html, levels)` | 从块 HTML 提取标题 |
| `slugifyHeading(text)` | 生成 slug |
| `stripHtml(html)` / `decodeHtmlEntities(text)` | HTML 文本处理 |
| `TocItem` / `TocPluginOptions` / `TocPlugin` | 类型导出 |

## 渲染细节

目录项会为对应标题块写入 `id` 属性，重复标题得到 `-1`、`-2` 后缀；未知实体或无效的数字实体不会被解码；块列表中不再存在的标题会从目录移除，当前激活项被清除时 `activeId` 重置为空字符串。
