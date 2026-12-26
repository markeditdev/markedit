---
layout: home

hero:
  name: markedit
  text: Vue 3 Markdown 编辑器
  tagline: CodeMirror 6 + markdown-it + Web Worker + 虚拟滚动，10MB 文档依然流畅；每个功能都是独立插件，按需引入。
  actions:
    - theme: brand
      text: 快速上手
      link: /guide/getting-started
    - theme: alt
      text: 插件总览
      link: /plugins/
    - theme: alt
      text: 性能数据
      link: /guide/performance

features:
  - title: 大文件不卡顿
    details: 块级增量解析、Web Worker 渲染、预览区虚拟滚动、视口外不提前高亮。输入延迟基本不随文档规模增长。
  - title: 完全解耦的预览
    details: MdPreview 可脱离编辑器单独导出使用，支持响应式 source 或编辑器提供的增量编辑通道。
  - title: 独立插件生态
    details: GFM、Shiki 高亮、KaTeX 公式、Mermaid 图表、上传与目录均为独立 npm 包，ESM + CJS + 类型声明，Tree-shaking 友好。
  - title: CSS 变量主题
    details: 亮 / 暗两套主题由 --mk-* 变量驱动，支持 light / dark / auto 与运行时切换，无需重新渲染高亮结果。
  - title: Composables 驱动
    details: useEditor、usePreview、useToolbar、useShortcuts、useTheme、useScrollSync 等逻辑全部抽离，组件只负责视图。
  - title: 面向扩展
    details: MarkeditPlugin 提供 setupMarkdownIt、transformHtml、onBlocksChange、onBlockMount、editorExtensions 等钩子。
---
