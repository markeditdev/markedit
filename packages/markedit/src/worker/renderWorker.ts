/**
 * Markdown render worker.
 *
 * Owns the full document and the block list; parses full documents on `init`
 * and incrementally re-parses only the affected region on every `edit`.
 * Runs with markdown-it only (no Vue / DOM access).
 */
import { MarkdownBlockParser } from '../core/blockParser'
import type { WorkerRequest, WorkerResponse } from './protocol'

interface WorkerScope {
  postMessage(message: WorkerResponse): void
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null
}

const scope = self as unknown as WorkerScope
const parser = new MarkdownBlockParser()

function send(message: WorkerResponse): void {
  scope.postMessage(message)
}

scope.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const message = event.data
  try {
    if (message.type === 'init') {
      const blocks = parser.setSource(message.doc, message.version)
      send({ type: 'init-result', version: message.version, blocks })
      return
    }
    if (message.type === 'edit') {
      const patch = parser.applyEdit(message.edit, message.version)
      if (patch) send({ type: 'patch', patch })
      else send({ type: 'resync' })
    }
  } catch (error) {
    send({
      type: 'error',
      message: error instanceof Error ? error.message : String(error),
    })
  }
}
