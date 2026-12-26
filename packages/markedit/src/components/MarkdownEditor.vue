<script setup lang="ts">
import { computed, provide, ref, watch } from 'vue'
import { EditChannelKey } from '../core/keys'
import { useEditor } from '../composables/useEditor'
import { useScrollSync } from '../composables/useScrollSync'
import { useShortcuts } from '../composables/useShortcuts'
import { useTheme } from '../composables/useTheme'
import { useToolbar } from '../composables/useToolbar'
import { useMarkeditStore } from '../stores/editor'
import type { DocumentEdit, EditChannel, MarkeditPlugin, ThemeMode } from '../types'
import MarkdownToolbar from './MarkdownToolbar.vue'
import MdPreview from './MdPreview.vue'
import styles from './MarkdownEditor.module.css'

const props = withDefaults(
  defineProps<{
    modelValue?: string
    plugins?: MarkeditPlugin[]
    theme?: ThemeMode
    /** CSS height of the editor shell, e.g. `640px` or `100%`. */
    height?: string
    placeholder?: string
    toolbar?: boolean
    scrollSync?: boolean
    readOnly?: boolean
    /** Render the preview in a Web Worker. `false` forces the main-thread incremental renderer. */
    worker?: boolean
  }>(),
  {
    height: '640px',
    placeholder: 'Start writing Markdown…',
    toolbar: true,
    scrollSync: true,
    readOnly: false,
  },
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  (e: 'change', value: string): void
  (e: 'save', value: string): void
}>()

const store = useMarkeditStore()
const rootEl = ref<HTMLElement | null>(null)
const previewRef = ref<InstanceType<typeof MdPreview> | null>(null)

if (props.modelValue !== undefined) {
  store.setMarkdown(props.modelValue, 'external')
}

watch(
  () => props.modelValue,
  (value) => {
    if (value !== undefined && value !== store.markdown) store.setMarkdown(value, 'external')
  },
)

watch(
  () => store.markdown,
  (value) => {
    emit('update:modelValue', value)
    emit('change', value)
  },
)

watch(
  () => props.scrollSync,
  (enabled) => {
    store.setScrollSyncEnabled(enabled)
  },
  { immediate: true },
)

useTheme({ target: rootEl, mode: () => props.theme })

// Incremental preview channel: keeps edits as a small log and materializes
// the full document only when a snapshot is requested (init/resync), so a
// keystroke never copies the whole document on the main thread.
const editListeners = new Set<(edit: DocumentEdit, version: number) => void>()
let editVersion = 0
let editBaseDoc = store.markdown
let pendingEdits: DocumentEdit[] = []

function materializeChannel(): void {
  if (pendingEdits.length === 0) return
  let doc = editBaseDoc
  for (const edit of pendingEdits) {
    doc = doc.slice(0, edit.from) + edit.insert + doc.slice(edit.to)
  }
  editBaseDoc = doc
  pendingEdits = []
}

function publishEdit(edit: DocumentEdit): void {
  pendingEdits.push(edit)
  editVersion += 1
  if (pendingEdits.length >= 256) materializeChannel()
  for (const listener of [...editListeners]) listener(edit, editVersion)
}

const editChannel: EditChannel = {
  getSnapshot: () => {
    materializeChannel()
    return { doc: editBaseDoc, version: editVersion }
  },
  subscribe: (listener) => {
    editListeners.add(listener)
    return () => {
      editListeners.delete(listener)
    }
  },
}
provide(EditChannelKey, editChannel)

const editor = useEditor({
  plugins: props.plugins,
  placeholder: props.placeholder,
  readOnly: props.readOnly,
  onEdit: (edit) => publishEdit(edit),
})
const { isReady: editorReady } = editor

const toolbarState = useToolbar(editor)
const toolbarActive = toolbarState.active

useShortcuts({
  editor,
  toolbar: toolbarState,
  onSave: () => emit('save', store.markdown),
})

const previewEl = computed<HTMLElement | null>(() => previewRef.value?.getElement() ?? null)
useScrollSync(editor, previewEl, { enabled: () => store.scrollSyncEnabled })

function handleToolbarExecute(actionId: string): void {
  toolbarState.execute(actionId)
}

defineExpose({
  editor,
  focus: () => editor.focus(),
  getView: () => editor.getView(),
  getValue: () => editor.getValue(),
  setValue: (value: string) => editor.setValue(value),
  scrollPreviewToLine: (line: number) => previewRef.value?.scrollToSourceLine(line),
})
</script>

<template>
  <div ref="rootEl" :class="[styles.editor, 'markedit']" :style="{ height: props.height }">
    <MarkdownToolbar
      v-if="props.toolbar"
      :groups="toolbarState.groups"
      :active="toolbarActive"
      :disabled="!editorReady"
      @execute="handleToolbarExecute"
    />
    <div :class="styles.body">
      <div :class="styles.pane">
        <div :ref="editor.container" :class="styles.editorHost" />
      </div>
      <div :class="[styles.pane, styles.previewPane]">
        <MdPreview
          ref="previewRef"
          :plugins="props.plugins"
          :theme="props.theme"
          :worker="props.worker"
        />
      </div>
    </div>
  </div>
</template>
