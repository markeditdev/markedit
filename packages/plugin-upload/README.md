# @markedits/plugin-upload

Drag-and-drop / paste upload plugin for [`@markedits/markedit`](https://www.npmjs.com/package/@markedits/markedit).

## Features

- **Drop & paste** — dropping files onto the editor or pasting a file from the
  clipboard triggers `onUpload`; plain text paste and drops are untouched.
- **Inline progress** — a CodeMirror widget shows filename, progress bar and
  percentage while uploading; it disappears when the Markdown snippet is inserted.
- **CORS-ready XHR uploader** — `createXhrUploader()` uses `XMLHttpRequest` for
  `upload.onprogress`, supports custom headers, cookies (`withCredentials`),
  timeouts, abort signals and configurable response parsing.
- **Flexible output** — images become `![alt](url)`, other files become
  `[name](url)`, or return your own Markdown snippet.

## Install

```bash
npm install @markedits/markedit @markedits/plugin-upload
```

## Usage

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

### Custom upload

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

### Progress and CORS

`createXhrUploader` reports progress through `XMLHttpRequest.upload.onprogress`.
The server must return CORS headers for cross-origin uploads:

```
Access-Control-Allow-Origin: https://your-app.example
Access-Control-Allow-Methods: POST, PUT, OPTIONS
Access-Control-Allow-Headers: Authorization, X-Requested-With
```

Set `withCredentials: true` only when the server also returns
`Access-Control-Allow-Credentials: true` (wildcard `*` origins are not allowed
with credentials). Network failures and blocked CORS requests surface as an
error message from the uploader.

Options:

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `onUpload` | `(file, ctx) => result` | — | Required upload handler; `ctx` has `onProgress` and `signal` |
| `accept` | `(file) => boolean` | all files | Filter accepted files |
| `maxSize` | `number` | 25 MB | Maximum file size in bytes |
| `insert` | `'auto' \| 'image' \| 'link' \| fn` | `'auto'` | Markdown insertion mode |
| `showProgress` | `boolean` | `true` | Show inline progress widget |
| `onError` / `onComplete` | callbacks | — | Upload result hooks |

Helper exports: `buildUploadMarkdown`, `escapeMarkdownLabel`,
`extractFilesFromTransfer`, `createXhrUploader`.

## Exports & tree-shaking

ESM + CJS + `.d.ts`; `sideEffects: false`; CodeMirror packages are peer
dependencies.

## Development

```bash
npm run build
npm run test
npm run typecheck
```
