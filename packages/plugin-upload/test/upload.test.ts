import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildUploadMarkdown,
  createUploadPlugin,
  createXhrUploader,
  escapeMarkdownLabel,
  extractFilesFromTransfer,
  uploadPlugin,
  type UploadResult,
} from '../src/index'

afterEach(() => {
  vi.restoreAllMocks()
})

function makeFile(name: string, type: string): File {
  return new File(['hello'], name, { type })
}

describe('@markedits/plugin-upload', () => {
  it('escapes markdown labels', () => {
    expect(escapeMarkdownLabel('a[b]c\nd')).toBe('a\\[b\\]c d')
  })

  it('builds image markdown for image files and links otherwise', () => {
    const image = makeFile('diagram.png', 'image/png')
    const doc = makeFile('report.pdf', 'application/pdf')
    expect(buildUploadMarkdown(image, { url: 'https://cdn.test/a.png' })).toBe(
      '![diagram.png](https://cdn.test/a.png)',
    )
    expect(buildUploadMarkdown(doc, 'https://cdn.test/report.pdf')).toBe(
      '[report.pdf](https://cdn.test/report.pdf)',
    )
    expect(
      buildUploadMarkdown(image, { url: 'https://cdn.test/a b.png', alt: 'My [image]' }),
    ).toBe('![My \\[image\\]](<https://cdn.test/a b.png>)')
  })

  it('supports custom snippets, titles and insert modes', () => {
    const image = makeFile('pic.png', 'image/png')
    expect(
      buildUploadMarkdown(image, { url: 'https://x/y', title: 'Hi "there"' }, 'link'),
    ).toBe('[pic.png](https://x/y "Hi \\"there\\"")')
    expect(
      buildUploadMarkdown(image, { url: 'https://x/y', markdown: '<img src="..." />' }),
    ).toBe('<img src="..." />')
    expect(
      buildUploadMarkdown(image, 'https://x/y', () => 'CUSTOM'),
    ).toBe('CUSTOM')
  })

  it('creates an XHR uploader with progress, response parsing and abort support', async () => {
    type Handler = ((event: unknown) => void) | null
    let progressHandler: Handler = null
    const fakeXhr: Record<string, unknown> = {
      upload: {
        set onprogress(fn: Handler) {
          progressHandler = fn
        },
      },
      status: 0,
      responseText: '',
      withCredentials: false,
      timeout: 0,
      open: (method: string, url: string) => {
        fakeXhr.method = method
        fakeXhr.url = url
      },
      setRequestHeader: () => {},
      abort: () => {
        ;(fakeXhr.onabort as (() => void) | undefined)?.()
      },
      send: () => {
        progressHandler?.({ lengthComputable: true, loaded: 25, total: 100 })
        fakeXhr.status = 201
        fakeXhr.responseText = JSON.stringify({ url: 'https://cdn.test/x.png', alt: 'x' })
        ;(fakeXhr.onload as (() => void) | undefined)?.()
      },
    }

    const progress: number[] = []
    const uploader = createXhrUploader({
      url: 'https://api.test/upload',
      headers: { 'X-Test': '1' },
      withCredentials: true,
      xhrFactory: () => fakeXhr as unknown as XMLHttpRequest,
    })
    const result = await uploader(makeFile('x.png', 'image/png'), {
      signal: new AbortController().signal,
      onProgress: (percent) => progress.push(percent),
    })
    expect(fakeXhr.method).toBe('POST')
    expect(fakeXhr.url).toBe('https://api.test/upload')
    expect(fakeXhr.withCredentials).toBe(true)
    expect(result).toEqual({ url: 'https://cdn.test/x.png', alt: 'x' })
    expect(progress).toEqual([0, 25])
  })

  it('reports CORS/network failures', async () => {
    const fakeXhr: Record<string, unknown> = {
      upload: {},
      status: 0,
      open: () => {},
      setRequestHeader: () => {},
      abort: () => {},
      send: () => {
        ;(fakeXhr.onerror as (() => void) | undefined)?.()
      },
    }
    const uploader = createXhrUploader({
      url: 'https://api.test/upload',
      xhrFactory: () => fakeXhr as unknown as XMLHttpRequest,
    })
    await expect(
      uploader(makeFile('a.png', 'image/png'), {
        signal: new AbortController().signal,
        onProgress: () => {},
      }),
    ).rejects.toThrow(/CORS/)
  })

  it('exposes a plugin with editor extensions', () => {
    const plugin = uploadPlugin({ onUpload: () => 'https://cdn.test/file' })
    expect(plugin.name).toBe('@markedits/plugin-upload')
    const extensions = plugin.editorExtensions!()
    expect(Array.isArray(extensions)).toBe(true)
    expect((extensions as unknown[]).length).toBe(2)
  })
})

interface FakeXhr extends Record<string, unknown> {
  upload?: { onprogress?: ((event: ProgressEvent) => void) | null }
  open: (method: string, url: string, async?: boolean) => void
  setRequestHeader: (name: string, value: string) => void
  send: (body?: unknown) => void
  abort: () => void
}

function createFakeXhr(overrides: Partial<FakeXhr> = {}): {
  xhr: FakeXhr
  respond: (status: number, text: string) => void
  fire: (name: string, event?: unknown) => void
} {
  const xhr: FakeXhr = {
    upload: {},
    status: 0,
    responseText: '',
    timeout: 0,
    withCredentials: false,
    open: vi.fn(),
    setRequestHeader: vi.fn(),
    send: vi.fn(),
    abort: vi.fn(),
    ...overrides,
  }
  return {
    xhr,
    respond(status, text) {
      xhr.status = status
      xhr.responseText = text
      ;(xhr.onload as (() => void) | undefined)?.()
    },
    fire(name, event) {
      const handler = xhr[name] as ((arg: unknown) => void) | undefined
      handler?.(event)
    },
  }
}

async function runResponse(
  responseText: string,
  status = 200,
  options: { parseResponse?: (xhr: XMLHttpRequest, file: File) => UploadResult } = {},
): Promise<UploadResult> {
  const fake = createFakeXhr({
    send: () => {
      fake.respond(status, responseText)
    },
  })
  const uploader = createXhrUploader({
    url: 'https://api.test/upload',
    xhrFactory: () => fake.xhr as unknown as XMLHttpRequest,
    ...(options.parseResponse ? { parseResponse: options.parseResponse } : {}),
  })
  return uploader(makeFile('file.png', 'image/png'), {
    signal: new AbortController().signal,
    onProgress: () => {},
  })
}

describe('@markedits/plugin-upload helpers', () => {
  it('covers label escaping, URL formatting and insert modes', () => {
    expect(escapeMarkdownLabel('a\\b\nc')).toBe('a\\\\b c')
    expect(escapeMarkdownLabel('a]b[c')).toBe('a\\]b\\[c')
    const pdf = makeFile('report.pdf', 'application/pdf')
    expect(buildUploadMarkdown(pdf, 'https://x/y', 'image')).toBe('![report.pdf](https://x/y)')
    expect(buildUploadMarkdown(pdf, { url: 'https://x/y', alt: 'Doc' }, 'auto')).toBe(
      '[Doc](https://x/y)',
    )
    expect(buildUploadMarkdown(pdf, { url: 'https://x/a>b c' })).toBe(
      '[report.pdf](<https://x/a%3Eb c>)',
    )
    expect(buildUploadMarkdown(pdf, 'https://x/a(1)')).toBe(
      '[report.pdf](<https://x/a(1)>)',
    )
  })

  it('extracts files from DataTransfer files and items', () => {
    expect(extractFilesFromTransfer(null)).toEqual([])
    const first = makeFile('one.txt', 'text/plain')
    const second = makeFile('two.txt', 'text/plain')

    const fromFiles = {
      files: { length: 2, item: (index: number) => [first, second][index] ?? null },
    } as unknown as DataTransfer
    expect(extractFilesFromTransfer(fromFiles)).toEqual([first, second])

    const withNullFile = {
      files: { length: 2, item: (index: number) => (index === 0 ? null : second) },
    } as unknown as DataTransfer
    expect(extractFilesFromTransfer(withNullFile)).toEqual([second])

    const fromItems = {
      files: { length: 0, item: () => null },
      items: [
        { kind: 'file', getAsFile: () => first },
        { kind: 'string', getAsFile: () => null },
        { kind: 'file', getAsFile: () => null },
        null,
      ],
    } as unknown as DataTransfer
    expect(extractFilesFromTransfer(fromItems)).toEqual([first])

    expect(extractFilesFromTransfer({} as DataTransfer)).toEqual([])
  })

  it('supports custom XHR options, headers, method, field name and parser', async () => {
    const file = makeFile('photo.png', 'image/png')
    let sentBody: FormData | null = null
    const fake = createFakeXhr({
      upload: undefined,
      send: (body?: unknown) => {
        sentBody = body as FormData
        fake.respond(200, 'ignored')
      },
    })
    const parseResponse = vi.fn(() => ({ url: 'https://cdn.test/parsed', alt: 'parsed' }))
    const progress = vi.fn()
    const uploader = createXhrUploader({
      url: (f) => `https://api.test/${f.name}`,
      method: 'PUT',
      fieldName: 'upload',
      headers: (f) => ({ 'X-Name': f.name }),
      timeout: 5000,
      withCredentials: true,
      parseResponse,
      xhrFactory: () => fake.xhr as unknown as XMLHttpRequest,
    })

    const result = await uploader(file, {
      signal: new AbortController().signal,
      onProgress: progress,
    })
    expect(fake.xhr.open).toHaveBeenCalledWith('PUT', 'https://api.test/photo.png', true)
    expect(fake.xhr.setRequestHeader).toHaveBeenCalledWith('X-Name', 'photo.png')
    expect(fake.xhr.timeout).toBe(5000)
    expect(fake.xhr.withCredentials).toBe(true)
    expect(sentBody).toBeInstanceOf(FormData)
    expect((sentBody as unknown as FormData).get('upload')).toBeTruthy()
    expect(parseResponse).toHaveBeenCalledWith(fake.xhr, file)
    expect(result).toEqual({ url: 'https://cdn.test/parsed', alt: 'parsed' })
    expect(progress).toHaveBeenCalledWith(0)
  })

  it('parses default response variants and rejects invalid payloads', async () => {
    const file = makeFile('file.png', 'image/png')
    await expect(runResponse(JSON.stringify('https://cdn.test/plain'))).resolves.toEqual({
      url: 'https://cdn.test/plain',
      alt: 'file.png',
    })
    await expect(
      runResponse(
        JSON.stringify({
          url: 'https://cdn.test/x',
          alt: 'x',
          title: 'Title',
          markdown: '![x](https://cdn.test/x)',
        }),
      ),
    ).resolves.toEqual({
      url: 'https://cdn.test/x',
      alt: 'x',
      title: 'Title',
      markdown: '![x](https://cdn.test/x)',
    })
    await expect(runResponse('https://cdn.test/raw')).resolves.toEqual({
      url: 'https://cdn.test/raw',
      alt: 'file.png',
    })
    await expect(runResponse('data:image/png;base64,abc')).resolves.toEqual({
      url: 'data:image/png;base64,abc',
      alt: 'file.png',
    })
    await expect(runResponse('/uploads/file.png')).resolves.toEqual({
      url: '/uploads/file.png',
      alt: 'file.png',
    })

    await expect(runResponse('')).rejects.toThrow('Upload response was empty')
    await expect(runResponse(JSON.stringify({ url: 42 }))).rejects.toThrow(
      'missing a string "url" field',
    )
    await expect(runResponse('null')).rejects.toThrow('missing a string "url" field')
    await expect(runResponse('not a url or json')).rejects.toThrow(
      'not valid JSON or a URL',
    )
    await expect(runResponse('https://cdn.test/x', 500)).rejects.toThrow(
      'Upload failed with HTTP 500',
    )
    expect(file).toBeInstanceOf(File)
  })

  it('reports progress fractions, timeouts, send failures and network errors', async () => {
    const file = makeFile('a.png', 'image/png')

    // Progress events are clamped and ignore non-computable totals.
    const progress: number[] = []
    const progressFake = createFakeXhr({
      upload: {},
      send: () => {
        const handler = progressFake.xhr.upload?.onprogress
        handler?.({ lengthComputable: false, loaded: 10, total: 100 } as ProgressEvent)
        handler?.({ lengthComputable: true, loaded: 10, total: 0 } as ProgressEvent)
        handler?.({ lengthComputable: true, loaded: 150, total: 100 } as ProgressEvent)
        handler?.({ lengthComputable: true, loaded: 50, total: 100 } as ProgressEvent)
        progressFake.respond(200, 'https://cdn.test/ok')
      },
    })
    await createXhrUploader({
      url: 'https://api.test/upload',
      xhrFactory: () => progressFake.xhr as unknown as XMLHttpRequest,
    })(file, {
      signal: new AbortController().signal,
      onProgress: (value) => progress.push(value),
    })
    expect(progress).toEqual([0, 100, 50])

    // Timeout and network errors reject with descriptive messages.
    const timeoutFake = createFakeXhr({
      send: () => timeoutFake.fire('ontimeout'),
    })
    await expect(
      createXhrUploader({
        url: 'https://api.test/upload',
        xhrFactory: () => timeoutFake.xhr as unknown as XMLHttpRequest,
      })(file, { signal: new AbortController().signal, onProgress: () => {} }),
    ).rejects.toThrow('Upload timed out')

    // Throwing open() rejects even with non-Error values.
    const openFake = createFakeXhr({
      open: () => {
        throw new Error('open failed')
      },
    })
    await expect(
      createXhrUploader({
        url: 'https://api.test/upload',
        xhrFactory: () => openFake.xhr as unknown as XMLHttpRequest,
      })(file, { signal: new AbortController().signal, onProgress: () => {} }),
    ).rejects.toThrow('open failed')

    const stringThrowFake = createFakeXhr({
      open: () => {
        throw 'string failure'
      },
    })
    await expect(
      createXhrUploader({
        url: 'https://api.test/upload',
        xhrFactory: () => stringThrowFake.xhr as unknown as XMLHttpRequest,
      })(file, { signal: new AbortController().signal, onProgress: () => {} }),
    ).rejects.toThrow('string failure')

    const sendFake = createFakeXhr({
      send: () => {
        throw new Error('send failed')
      },
    })
    await expect(
      createXhrUploader({
        url: 'https://api.test/upload',
        xhrFactory: () => sendFake.xhr as unknown as XMLHttpRequest,
      })(file, { signal: new AbortController().signal, onProgress: () => {} }),
    ).rejects.toThrow('send failed')
  })

  it('handles aborted signals before and during the upload', async () => {
    const file = makeFile('a.png', 'image/png')

    const preAborted = createFakeXhr()
    const controller = new AbortController()
    controller.abort()
    await expect(
      createXhrUploader({
        url: 'https://api.test/upload',
        xhrFactory: () => preAborted.xhr as unknown as XMLHttpRequest,
      })(file, { signal: controller.signal, onProgress: () => {} }),
    ).rejects.toThrow('Upload aborted')
    expect(preAborted.xhr.send).not.toHaveBeenCalled()

    const during = createFakeXhr({
      abort: vi.fn(() => during.fire('onabort')),
    })
    const controller2 = new AbortController()
    const pending = createXhrUploader({
      url: 'https://api.test/upload',
      xhrFactory: () => during.xhr as unknown as XMLHttpRequest,
    })(file, { signal: controller2.signal, onProgress: () => {} })
    controller2.abort()
    await expect(pending).rejects.toThrow('Upload aborted')
    expect(during.xhr.abort).toHaveBeenCalled()

    // Late callbacks after settling are ignored.
    const double = createFakeXhr({
      send: () => {
        double.respond(200, 'https://cdn.test/one')
        double.fire('onerror')
        double.fire('onload')
      },
    })
    await expect(
      createXhrUploader({
        url: 'https://api.test/upload',
        xhrFactory: () => double.xhr as unknown as XMLHttpRequest,
      })(file, { signal: new AbortController().signal, onProgress: () => {} }),
    ).resolves.toEqual({ url: 'https://cdn.test/one', alt: 'a.png' })
  })

  it('exports the alias and disposes cleanly', () => {
    expect(createUploadPlugin).toBe(uploadPlugin)
    const plugin = uploadPlugin({ onUpload: () => 'https://x' })
    expect(() => plugin.dispose?.()).not.toThrow()
  })
})
