# 性能与大文件

markedit 的设计目标是让 1 万字、10 万字的 Markdown 文档在编辑时保持接近小文档的输入延迟。核心由四项机制组成。

## 1. 块级增量解析

`MarkdownBlockParser` 把文档拆成顶层块（标题、段落、列表、表格、代码块等），每个 `PreviewBlock` 记录：

- `id`：稳定标识，用于虚拟列表 key 与高度缓存；
- `startLine` / `endLine`：0 起始源码行范围；
- `html`：该块的 HTML 片段；
- `textLength`：近似可见文本长度，用于高度估算；
- `source`：原始 Markdown，供插件转换与 DOM 钩子使用。

编辑时只根据 `DocumentEdit` 重解析受影响块及相邻块（处理合并与拆分），尾部块的 `lineDelta` 只做行号平移，返回 `BlockPatch`。`MdPreview` 的虚拟列表随后只更新受影响区域。

## 2. Web Worker 渲染

`renderWorker` 持有文档与块列表，在主线程之外执行增量解析。主线程通过 `EditChannel` 向 Worker 发送 `{ from, to, insert }` 形式的增量编辑；只有初始化与重同步时才传输完整快照。

- 只有声明了 `setupMarkdownIt` 的插件会让预览回退到主线程引擎；
- `transformHtml` 在引擎产出块 HTML 之后于主线程逐块执行，Worker 与主线程模式都生效，因此任务列表等后处理不会破坏 Worker 路径；
- Worker 不可用（不支持 `Worker`、构造失败或运行错误）时自动回退到主线程增量引擎，接口保持一致。

## 3. 预览区虚拟滚动

`useVirtualBlocks` 只渲染视口内以及上下 `overscan`（默认 400px）范围内的块：

- 高度优先使用 `ResizeObserver` 实测值并按块 `id` 缓存；未测量的块通过 `estimateBlockHeight` 按源码行数与文本长度估算；
- 实测高度变化时以当前视口顶部块为锚点补偿 `scrollTop`，避免内容跳动；
- 行号定位通过二分查找 `Float64Array` 中的块偏移完成，TOC 等插件可以跳转到尚未挂载的块。

## 4. 视口外不提前处理

插件的 `onBlockMount(el, block, ctx)` 只在块挂载时调用，并可通过 `ctx.whenVisible(cb)` 把昂贵工作（代码高亮、公式渲染、Mermaid 绘制）推迟到块真正进入视口。未引入的 Mermaid 文档不会下载 `mermaid`。

## 实测结果

环境：Windows 10 / Microsoft Edge 无头模式 / Vite 开发服务器 / `worker` 模式，视口 1440×900，playground 开启全部插件与目录侧栏。每个规模生成确定性文档，记录从页面时间原点到预览首次出现非空块的时间（首次渲染），以及在文档开头连续输入 25 次按键从 `keydown` 到预览 DOM 反映编辑的耗时。

| 文档规模 | 首次渲染 | 输入延迟（中位数） | 输入延迟（p95） | 视口渲染块 / 总块数 |
| ---: | ---: | ---: | ---: | ---: |
| 1,000 行 | 1376.8 ms | 23.4 ms | 27.7 ms | 14 / 338 |
| 5,000 行 | 1067.9 ms | 29.4 ms | 48.4 ms | 14 / 1688 |
| 10,000 行 | 1381.2 ms | 26.4 ms | 34.3 ms | 14 / 3374 |

说明：

- 首次渲染包含 Vite 开发模式的模块加载与首次编译，数值波动较大；生产构建会明显更快。
- 输入延迟基本不随文档规模增长：总块数从 338 增至 3374 时，视口始终只渲染约 14 个块。
- 使用 `?plugins=none` 可测得关闭插件的主包基线（约 22 ms 中位输入延迟）。

### 复现基准

```bash
npm run dev          # 终端 A
npm run benchmark    # 终端 B，驱动本机 Edge 无头模式
```

可通过环境变量覆盖参数：`BENCH_SIZES=1000,5000,10000`、`BENCH_KEYS=25`、`BENCH_WORKER=0`（主线程引擎对比）、`BENCH_URL`、`EDGE_PATH`。

## 与同类项目的对比

下表按公开定位与能力维度对比，而非在同一台机器上逐项跑分。不同项目在默认配置、内置插件、主题与示例文档上的差异很大，建议在相同文档、相同浏览器与相同插件集合下自行实测；markedit 的仓库已内置 `scripts/benchmark.mjs` 可直接复现本页数据。

| 维度 | markedit | Vditor | Bytemd | md-editor-v3 |
| --- | --- | --- | --- | --- |
| 编辑器内核 | CodeMirror 6 | 自研 contenteditable / 多模式（wysiwyg、ir、sv） | CodeMirror 6 | CodeMirror 6 / Monaco（按需） |
| 解析器 | markdown-it | 自研 Lute | remark / rehype 生态 | markdown-it |
| 预览侧渲染 | Web Worker + 块级增量解析 | 主线程（Lute 原生 WASM） | 主线程 | 主线程 |
| 大文档策略 | 块级增量 + 预览虚拟滚动 + 实测高度锚点 | 依赖 Lute 性能 | 无内置虚拟滚动 | 分屏/预览模式可选，无内置块级虚拟滚动 |
| 插件模型 | 独立 npm 包，按需引入，Tree-shaking 友好 | 内置多模式与扩展 API | 插件函数 / 组件扩展 | 内置扩展与工具栏配置 |
| 高亮 / 公式 / 图表 | 独立插件：Shiki / KaTeX / Mermaid，视口懒加载 | 内置，按配置启用 | 依赖 remark/rehype 插件 | 内置或依赖外部扩展（如 katex、mermaid） |
| 主题 | CSS 变量，亮 / 暗 / auto，运行时切换 | 多套内置主题 | 主题 API | 多主题与 CSS 变量 |
| 框架耦合 | Vue 3（`MdPreview` 可独立使用） | 框架无关 | React | Vue 3 |
| 包体积控制 | 每个功能独立包，`sideEffects: false`，重依赖动态 `import()` | 单包内置多模式 | 按插件引入 | 单包 + 按需引入语言/主题 |

markedit 的差异化重点：

- **Worker 渲染路径**：解析不占用主线程，插件通过 `transformHtml` 与 `onBlockMount` 保持兼容；
- **大文档输入延迟稳定**：块级增量解析 + 虚拟滚动，输入延迟与总块数基本无关；
- **真正的按需加载**：Shiki 语言包、KaTeX、Mermaid 都只在可见块上动态加载，Mermaid 更是检测到代码块才加载运行时；
- **独立发布的插件包**：每个插件独立版本、独立 README 与单元测试，未使用的插件不会进入产物。

## 增量解析的边界

- 引用式链接（`[text][ref]`）的定义若与引用不在同一局部重解析区域，编辑后可能暂时无法解析；需要严格跨块引用时可调用 `usePreview().resync()` 触发全量重解析。
- 块 HTML 变化会导致该块重新生成 id，旧高度缓存自动丢弃并重新测量。
- 插件列表变化时 `MdPreview` 会重新挂载视口内块（通过 `pluginEpoch` 改变 key），确保被就地修改过的 DOM（Shiki / KaTeX / Mermaid）按新的插件集合重新水合。
