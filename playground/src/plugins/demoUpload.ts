import type { UploadHandler } from '@markedits/plugin-upload'

const wait = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Upload aborted', 'AbortError'))
      return
    }
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = (): void => {
      window.clearTimeout(timer)
      reject(new DOMException('Upload aborted', 'AbortError'))
    }
    signal.addEventListener('abort', onAbort, { once: true })
  })

/**
 * Demo uploader for the playground: simulates network upload progress with
 * XHR-free timers and returns an object URL for images or a mock CDN URL for
 * other files. Swap it for `createXhrUploader({ url: '/api/upload' })` to try
 * real uploads with CORS and progress events.
 */
export function createDemoUploadHandler(): UploadHandler {
  return async (file, { onProgress, signal }) => {
    const steps = 5
    for (let step = 1; step <= steps; step += 1) {
      await wait(90, signal)
      onProgress((step / steps) * 100)
    }
    if (file.type.startsWith('image/')) {
      return {
        url: URL.createObjectURL(file),
        alt: file.name.replace(/\.[^.]+$/, ''),
      }
    }
    return {
      url: `https://cdn.example.test/uploads/${encodeURIComponent(file.name)}`,
      alt: file.name,
    }
  }
}
