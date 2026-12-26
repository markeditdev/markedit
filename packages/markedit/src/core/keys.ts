import type { InjectionKey } from 'vue'
import type { EditChannel, PreviewContext } from '../types'

/** Provided by MarkdownEditor; consumed by MdPreview to receive incremental edits. */
export const EditChannelKey: InjectionKey<EditChannel> = Symbol('markedit-edit-channel')

/** Preview runtime context, injected so blocks and plugins can access scroll utilities. */
export const PreviewRootKey: InjectionKey<PreviewContext> = Symbol('markedit-preview-root')
