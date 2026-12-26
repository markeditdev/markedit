import { defineConfig } from 'vitepress'

const rawBase = process.env.DOCS_BASE || '/markedit/'
const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`

const sidebar = [
  {
    text: '指南',
    items: [
      { text: '快速上手', link: '/guide/getting-started' },
      { text: '编辑器与独立预览', link: '/guide/editor' },
      { text: '主题', link: '/guide/theming' },
      { text: '工具栏与快捷键', link: '/guide/toolbar-shortcuts' },
      { text: '性能与大文件', link: '/guide/performance' },
      { text: '插件系统', link: '/guide/plugins' },
    ],
  },
  {
    text: '插件',
    items: [
      { text: '插件总览', link: '/plugins/' },
      { text: '@markedits/plugin-gfm', link: '/plugins/gfm' },
      { text: '@markedits/plugin-highlight', link: '/plugins/highlight' },
      { text: '@markedits/plugin-math', link: '/plugins/math' },
      { text: '@markedits/plugin-mermaid', link: '/plugins/mermaid' },
      { text: '@markedits/plugin-upload', link: '/plugins/upload' },
      { text: '@markedits/plugin-toc', link: '/plugins/toc' },
    ],
  },
  {
    text: '参考',
    items: [
      { text: 'Composables', link: '/api/composables' },
      { text: 'Pinia Store', link: '/api/store' },
      { text: '贡献指南', link: '/contributing' },
    ],
  },
]

export default defineConfig({
  base,
  lang: 'zh-CN',
  title: 'markedit',
  description: 'Vue 3 Markdown 编辑器：CodeMirror 6 + markdown-it + 虚拟滚动 + 独立插件生态',
  cleanUrls: true,
  lastUpdated: true,
  head: [
    ['meta', { name: 'theme-color', content: '#3b82f6' }],
    ['link', { rel: 'icon', type: 'image/svg+xml', href: `${base}logo.svg` }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:title', content: 'markedit' }],
    ['meta', { property: 'og:description', content: 'Vue 3 Markdown 编辑器：CodeMirror 6 + markdown-it + 虚拟滚动 + 独立插件生态' }],
  ],
  themeConfig: {
    logo: '/logo.svg',
    siteTitle: 'markedit',
    nav: [
      { text: '指南', link: '/guide/getting-started', activeMatch: '/guide/' },
      { text: '插件', link: '/plugins/', activeMatch: '/plugins/' },
      { text: 'API', link: '/api/composables', activeMatch: '/api/' },
      { text: '贡献', link: '/contributing', activeMatch: '/contributing' },
    ],
    sidebar,
    search: {
      provider: 'local',
      options: {
        translations: {
          button: { buttonText: '搜索文档', buttonAriaLabel: '搜索文档' },
          modal: {
            displayDetails: '显示详细列表',
            resetButtonTitle: '清除查询条件',
            backButtonTitle: '关闭搜索',
            noResultsText: '未找到相关结果',
            footer: {
              selectText: '选择',
              navigateText: '切换',
              closeText: '关闭',
            },
          },
        },
      },
    },
    socialLinks: [{ icon: 'github', link: 'https://github.com/markeditdev/markedit' }],
    editLink: {
      pattern: 'https://github.com/markeditdev/markedit/edit/main/docs/:path',
      text: '在 GitHub 编辑此页',
    },
    outline: { level: [2, 3], label: '本页目录' },
    docFooter: { prev: '上一页', next: '下一页' },
    returnToTopLabel: '回到顶部',
    sidebarMenuLabel: '菜单',
    darkModeSwitchLabel: '外观',
    lightModeSwitchTitle: '切换到浅色模式',
    darkModeSwitchTitle: '切换到深色模式',
    lastUpdated: { text: '最后更新于', formatOptions: { dateStyle: 'medium' } },
    notFound: {
      title: '页面未找到',
      quote: '这里没有你要找的内容，可以返回首页继续浏览。',
      linkLabel: '返回首页',
      linkText: '返回首页',
      code: '404',
    },
    footer: {
      message: '基于 MIT 许可证发布',
      copyright: 'Copyright © markedit contributors',
    },
  },
})
