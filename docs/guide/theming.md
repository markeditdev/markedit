# 主题

markedit 的主题全部由 CSS 变量驱动，默认定义在 `@markedits/markedit/style.css` 的 `:root` 与 `[data-markedit-theme='dark']` 选择器下。亮暗切换不需要重新解析或重新高亮文档。

## 运行时切换

```ts
import { useTheme } from '@markedits/markedit'

const { mode, resolved, setMode, toggle } = useTheme()

setMode('light')   // 'light' | 'dark' | 'auto'，会写入 localStorage('markedit-theme')
setMode('dark')
setMode('auto')    // 跟随系统 prefers-color-scheme
toggle()           // 在 light 与 dark 之间切换
```

`useTheme` 的返回值：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `mode` | `Ref<ThemeMode>` | 用户选择的模式 |
| `resolved` | `ComputedRef<ResolvedTheme>` | 实际生效的 `'light' \| 'dark'` |
| `setMode(mode)` | `(mode: ThemeMode) => void` | 设置模式并持久化 |
| `toggle()` | `() => void` | 在亮暗之间切换 |

多个组件调用 `useTheme()` 时共享同一份状态：存在 Pinia store 时使用 `store.themeMode`，否则使用模块级状态。模式会在目标元素（默认 `<html>`）上设置 `data-markedit-theme` 属性与 `style.colorScheme`。

## 受控模式与挂载目标

```ts
import { ref } from 'vue'
import { useTheme } from '@markedits/markedit'

const root = ref<HTMLElement | null>(null)
const mode = ref<'light' | 'dark' | 'light'>('auto')

useTheme({ target: root, mode })
```

| 选项 | 说明 |
| --- | --- |
| `target` | `Ref<HTMLElement \| null>`，属性挂载的元素，默认 `document.documentElement` |
| `mode` | `Ref<ThemeMode \| undefined>` 或 `ThemeMode`，传入后作为受控模式，不再读写持久化的全局状态 |

`MarkdownEditor` 已内置 `useTheme({ target: rootEl, mode: () => props.theme })`，因此每个编辑器实例都可以拥有独立的局部主题。

## 自定义主题变量

覆盖 `--mk-*` 变量即可定制外观：

```css
:root {
  --mk-bg: #ffffff;
  --mk-fg: #1f2328;
  --mk-border: #d0d7de;
  --mk-accent: #0969da;
  --mk-code-bg: #f6f8fa;
}

[data-markedit-theme='dark'] {
  --mk-bg: #0d1117;
  --mk-fg: #e6edf3;
  --mk-border: #30363d;
  --mk-accent: #58a6ff;
  --mk-code-bg: #161b22;
}
```

代码高亮插件输出的 Shiki 双主题颜色同样通过 CSS 变量（`--shiki-light` / `--shiki-dark`）在 `[data-markedit-theme='dark']` 下切换，因此自定义主题时无需重新运行高亮器。

## Mermaid 主题

`@markedits/plugin-mermaid` 默认 `theme: 'auto'`：浅色使用 `default`，深色使用 `dark`，随 `data-markedit-theme` 变化。也可以显式指定 `theme: 'forest'` 等固定主题。
