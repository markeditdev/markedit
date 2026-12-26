# @markedits/plugin-upload

拖拽 / 粘贴上传插件，提供编辑器内进度微件与开箱即用的 XHR 上传器。

## 特性

- **拖拽与粘贴**：把文件拖到编辑器或将剪贴板文件粘贴到编辑区会触发 `onUpload`；普通文本拖拽 / 粘贴不受影响。
- **行内进度**：上传期间在编辑器中显示 CodeMirror 微件（文件名、进度条与百分比），完成后自动移除并插入 Markdown。
- **CORS 友好的 XHR 上传器**：`createXhrUploader()` 基于 `XMLHttpRequest` 的 `upload.onprogress` 报告进度，支持自定义请求头、`withCredentials`、超时、`AbortSignal` 取消与自定义响应解析。
- **灵活的输出**：图片生成 `![alt](url)`，其他文件生成 `[name](url)`，也可以自定义插入逻辑。

## 安装

```bash
npm install @markedits/markedit @markedits/plugin-upload
```

## 用法

```vue
<script setup lang="ts">
import { MarkdownEditor } from '@markedits/markedit'
import { createXhrUploader, uploadPlugin } from '@markedits/plugin-upload'
import '@markedits/markedit/style.css'

const uploader = createXhrUploader({
  url: 'https://api.example.com/upload',
  fieldName: 'file',
  headers: { Authorization: `Bearer ${token}` },
  withCredentials: false,
})

const plugins = [uploadPlugin({ onUpload: uploader, maxSize: 10 * 1024 * 1024 })]
</script>

<template>
  <MarkdownEditor v-model="markdown" :plugins="plugins" />
</template>
```

### 自定义上传

```ts
uploadPlugin({
  async onUpload(file, { onProgress, signal }) {
    onProgress(10)
    const form = new FormData()
    form.append('file', file)
    const response = await fetch('/api/upload', { method: 'POST', body: form, signal })
    onProgress(100)
    const data = await response.json()
    return { url: data.url, alt: file.name }
  },
})
```

## 选项

| 选项 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `onUpload` | `(file, ctx) => Promise<UploadResult>` | — | 必填上传处理器；`ctx` 提供 `onProgress` 与 `signal` |
| `accept` | `(file) => boolean` | 全部接受 | 文件过滤 |
| `maxSize` | `number` | `25 * 1024 * 1024` | 最大文件大小（字节） |
| `insert` | `'auto' \| 'image' \| 'link' \| (file, result) => string` | `'auto'` | Markdown 插入方式 |
| `showProgress` | `boolean` | `true` | 是否显示行内进度微件 |
| `onError` / `onComplete` | 回调 | — | 上传失败 / 完成的钩子 |

### createXhrUploader 选项

| 选项 | 默认值 | 说明 |
| --- | --- | --- |
| `url` | — | 上传地址（必填） |
| `method` | `'POST'` | `'POST'` 或 `'PUT'` |
| `fieldName` | `'file'` | 表单字段名 |
| `headers` | — | 固定请求头对象或按文件返回的函数 |
| `withCredentials` / `timeout` | `false` / — | 透传给 XHR |
| `parseResponse(xhr, file)` | 内置解析 | 返回 `UploadResult`，内置支持字符串、JSON 与相对路径解析 |
| `xhrFactory` | `() => new XMLHttpRequest()` | 自定义 XHR 实例（测试或特殊环境） |

## CORS 要求

上传接口返回跨域响应时，服务器需要：

```
Access-Control-Allow-Origin: https://your-app.example
Access-Control-Allow-Methods: POST, PUT, OPTIONS
Access-Control-Allow-Headers: Authorization, X-Requested-With
```

使用 `withCredentials: true` 时服务器还必须返回 `Access-Control-Allow-Credentials: true`，且 `Access-Control-Allow-Origin` 不能是通配符 `*`。网络错误与被 CORS 拦截的请求会以明确错误抛出。

## 导出

| 导出 | 说明 |
| --- | --- |
| `uploadPlugin(options)` | 创建上传插件；别名 `createUploadPlugin` |
| `createXhrUploader(options)` | 创建带进度的 XHR 上传处理器 |
| `buildUploadMarkdown(file, result, mode?)` | 生成 Markdown 片段 |
| `escapeMarkdownLabel(text)` | 转义链接 / 图片替代文本中的 Markdown 特殊字符 |
| `extractFilesFromTransfer(transfer)` | 从 `DataTransfer` 提取文件列表 |

`insert` 的默认 `auto` 模式会把 `image/*` 文件渲染为图片语法，其余渲染为链接；使用 `'image'` 可强制图片语法。包含空格、括号等字符的 URL 会用 `<>` 包裹，`>` 转义为 `%3E`。
