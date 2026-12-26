// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import {
  uploadPlugin,
  type UploadContext,
  type UploadPluginOptions,
  type UploadResult,
} from '../src/index'

const views: EditorView[] = []

function mountUpload(options: UploadPluginOptions) {
  const plugin = uploadPlugin(options)
  const state = EditorState.create({
    doc: '',
    extensions: plugin.editorExtensions!(),
  })
  const view = new EditorView({ state, parent: document.body })
  vi.spyOn(view, 'focus').mockImplementation(() => {})
  views.push(view)
  return { plugin, view }
}

function makeTransfer(files: File[], types?: string[]): DataTransfer {
  return {
    files: {
      length: files.length,
      item: (index: number) => files[index] ?? null,
    },
    items: files.map((file) => ({ kind: 'file', getAsFile: () => file })),
    types: types ?? (files.length > 0 ? ['Files'] : []),
    dropEffect: 'none',
    getData: () => '',
  } as unknown as DataTransfer
}

function dispatchTransfer(
  view: EditorView,
  type: 'paste' | 'drop' | 'dragover',
  transfer: DataTransfer | null,
): Event {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(event, type === 'paste' ? 'clipboardData' : 'dataTransfer', {
    value: transfer,
  })
  view.contentDOM.dispatchEvent(event)
  return event
}

async function flush(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 0))
}

afterEach(() => {
  for (const view of views.splice(0)) view.destroy()
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

describe('@markedits/plugin-upload editor integration', () => {
  it('uploads a pasted image with an inline progress widget', async () => {
    let resolveUpload!: (value: UploadResult) => void
    let uploadContext: UploadContext | undefined
    const onUpload = vi.fn((_file: File, context: UploadContext) => {
      uploadContext = context
      return new Promise<UploadResult>((resolve) => {
        resolveUpload = resolve
      })
    })
    const onComplete = vi.fn()
    const { view } = mountUpload({ onUpload, onComplete })

    const file = new File(['png'], 'shot.png', { type: 'image/png' })
    const event = dispatchTransfer(view, 'paste', makeTransfer([file]))
    expect(event.defaultPrevented).toBe(true)
    expect(onUpload).toHaveBeenCalledTimes(1)
    expect(uploadContext?.signal).toBeInstanceOf(AbortSignal)
    await Promise.resolve()

    const widget = view.dom.querySelector('.markedit-upload')
    expect(widget).not.toBeNull()
    expect(widget?.getAttribute('role')).toBe('status')
    expect(widget?.querySelector('.markedit-upload-name')?.textContent).toBe('shot.png')
    expect(widget?.querySelector('.markedit-upload-percent')?.textContent).toBe('0%')
    expect(widget?.querySelector<HTMLElement>('.markedit-upload-fill')?.style.width).toBe('0%')
    expect(document.getElementById('markedit-upload-styles')).not.toBeNull()

    uploadContext!.onProgress(0)
    uploadContext!.onProgress(42.6)
    expect(view.dom.querySelector('.markedit-upload-percent')?.textContent).toBe('43%')
    expect(view.dom.querySelector('.markedit-upload')?.getAttribute('aria-label')).toBe(
      'Uploading shot.png: 43%',
    )
    uploadContext!.onProgress(-10)
    expect(view.dom.querySelector('.markedit-upload-percent')?.textContent).toBe('0%')
    uploadContext!.onProgress(250)
    expect(view.dom.querySelector('.markedit-upload-percent')?.textContent).toBe('100%')

    resolveUpload({ url: 'https://cdn.test/shot.png', alt: 'shot' })
    await flush()
    expect(view.state.doc.toString()).toBe('![shot](https://cdn.test/shot.png)')
    expect(view.state.selection.main.anchor).toBe(view.state.doc.length)
    expect(view.dom.querySelector('.markedit-upload')).toBeNull()
    expect(onComplete).toHaveBeenCalledWith(file, {
      url: 'https://cdn.test/shot.png',
      alt: 'shot',
    })
  })

  it('drops multiple accepted files sequentially and applies size/type filters', async () => {
    const onUpload = vi.fn(async (file: File) => `https://cdn.test/${file.name}`)
    const { view } = mountUpload({
      onUpload,
      accept: (file) => file.type.startsWith('image/') || file.name.endsWith('.md'),
      maxSize: 10,
    })

    const image = new File(['a'], 'a.png', { type: 'image/png' })
    const notes = new File(['hi'], 'notes.md', { type: 'text/markdown' })
    const tooBig = new File(['01234567890'], 'big.md', { type: 'text/markdown' })
    const wrongType = new File(['x'], 'skip.txt', { type: 'text/plain' })

    const event = dispatchTransfer(view, 'drop', makeTransfer([image, tooBig, wrongType, notes]))
    expect(event.defaultPrevented).toBe(true)
    await flush()

    expect(onUpload).toHaveBeenCalledTimes(2)
    expect(onUpload.mock.calls.map((call) => (call[0] as File).name)).toEqual([
      'a.png',
      'notes.md',
    ])
    expect(view.state.doc.toString()).toBe(
      '![a.png](https://cdn.test/a.png)[notes.md](https://cdn.test/notes.md)',
    )
    expect(view.state.selection.main.anchor).toBe(view.state.doc.length)
  })

  it('skips the progress widget when showProgress is false', async () => {
    let resolveUpload!: (value: UploadResult) => void
    let uploadContext!: UploadContext
    const onUpload = vi.fn((_file: File, context: UploadContext) => {
      uploadContext = context
      context.onProgress(50)
      return new Promise<UploadResult>((resolve) => {
        resolveUpload = resolve
      })
    })
    const { view } = mountUpload({ onUpload, showProgress: false })
    const file = new File(['x'], 'a.png', { type: 'image/png' })

    dispatchTransfer(view, 'paste', makeTransfer([file]))
    await Promise.resolve()
    expect(view.dom.querySelector('.markedit-upload')).toBeNull()

    uploadContext.onProgress(75)
    resolveUpload('https://cdn.test/a.png')
    await flush()
    expect(view.state.doc.toString()).toBe('![a.png](https://cdn.test/a.png)')
    expect(view.dom.querySelector('.markedit-upload')).toBeNull()
  })

  it('reports upload failures through onError or console.error', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const onError = vi.fn()
    const failure = new Error('upload failed')
    const file = new File(['x'], 'a.png', { type: 'image/png' })

    const first = mountUpload({
      onUpload: async () => {
        throw failure
      },
      onError,
    })
    dispatchTransfer(first.view, 'paste', makeTransfer([file]))
    await flush()
    expect(onError).toHaveBeenCalledWith(failure, file)
    expect(first.view.dom.querySelector('.markedit-upload')).toBeNull()
    expect(first.view.state.doc.toString()).toBe('')

    const second = mountUpload({
      onUpload: async () => {
        throw failure
      },
    })
    dispatchTransfer(second.view, 'paste', makeTransfer([file]))
    await flush()
    expect(consoleError).toHaveBeenCalledWith('[markedit] upload failed', failure)
    expect(second.view.dom.querySelector('.markedit-upload')).toBeNull()
  })

  it('handles dragover feedback and ignores non-file transfers', async () => {
    const onUpload = vi.fn(async () => 'https://cdn.test/x')
    const { view } = mountUpload({ onUpload, accept: () => false })

    const hover = dispatchTransfer(view, 'dragover', makeTransfer([], ['text/plain']))
    expect(hover.defaultPrevented).toBe(false)

    const fileTransfer = makeTransfer([new File(['x'], 'x.png', { type: 'image/png' })])
    const hoverFiles = dispatchTransfer(view, 'dragover', fileTransfer)
    expect(hoverFiles.defaultPrevented).toBe(true)
    expect(fileTransfer.dropEffect).toBe('copy')

    const hoverNull = dispatchTransfer(view, 'dragover', null)
    expect(hoverNull.defaultPrevented).toBe(false)

    const dropEmpty = dispatchTransfer(view, 'drop', makeTransfer([]))
    expect(dropEmpty.defaultPrevented).toBe(false)
    // CodeMirror handles plain-text paste itself, but the uploader ignores
    // transfers without files either way.
    dispatchTransfer(view, 'paste', makeTransfer([]))
    await flush()
    expect(onUpload).not.toHaveBeenCalled()

    // Non-file transfers never call the uploader. A rejected file is also
    // swallowed by the accept filter without calling onUpload.
    const rejected = new Event('drop', { bubbles: true, cancelable: true })
    Object.defineProperty(rejected, 'dataTransfer', {
      value: makeTransfer([new File(['x'], 'x.png', { type: 'image/png' })]),
    })
    view.contentDOM.dispatchEvent(rejected)
    expect(rejected.defaultPrevented).toBe(true)
    await flush()
    expect(onUpload).not.toHaveBeenCalled()
    expect(view.state.doc.toString()).toBe('')
  })
})
