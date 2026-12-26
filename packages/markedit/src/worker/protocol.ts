import type { BlockPatch, DocumentEdit, PreviewBlock } from '../types'

export interface InitRequest {
  type: 'init'
  doc: string
  version: number
}

export interface EditRequest {
  type: 'edit'
  edit: DocumentEdit
  version: number
}

export type WorkerRequest = InitRequest | EditRequest

export interface InitResponse {
  type: 'init-result'
  version: number
  blocks: PreviewBlock[]
}

export interface PatchResponse {
  type: 'patch'
  patch: BlockPatch
}

export interface ResyncResponse {
  type: 'resync'
}

export interface ErrorResponse {
  type: 'error'
  message: string
}

export type WorkerResponse = InitResponse | PatchResponse | ResyncResponse | ErrorResponse
