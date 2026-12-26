<script setup lang="ts">
import type { ToolbarActionId, ToolbarGroup } from '../composables/useToolbar'
import { formatShortcut } from '../composables/useToolbar'
import styles from './MarkdownToolbar.module.css'

const props = withDefaults(
  defineProps<{
    groups: ToolbarGroup[]
    active?: ReadonlySet<ToolbarActionId>
    disabled?: boolean
  }>(),
  { disabled: false },
)

const emit = defineEmits<{
  (e: 'execute', actionId: string): void
}>()

const SVG_OPEN =
  '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'

const icons: Record<ToolbarActionId, string> = {
  heading1: `${SVG_OPEN}<path d="M4 6v12M11 6v12M4 12h7"/><path d="M16 9l2.5-2v11"/></svg>`,
  heading2: `${SVG_OPEN}<path d="M4 6v12M11 6v12M4 12h7"/><path d="M15.5 8.2c.6-1 1.6-1.4 2.7-1.4 1.5 0 2.6.9 2.6 2.3 0 1.3-1.1 2.3-2.6 3.7L15.8 15h5"/></svg>`,
  heading3: `${SVG_OPEN}<path d="M4 6v12M11 6v12M4 12h7"/><path d="M15.6 7h4.6l-2.5 3.5c1.9.1 3 1.2 3 2.6 0 1.6-1.3 2.7-3.1 2.7-1.2 0-2.2-.4-2.8-1.2"/></svg>`,
  bold: `${SVG_OPEN}<path d="M7 5h4.8a3.4 3.4 0 0 1 0 6.8H7zM7 11.8h5.4a3.6 3.6 0 0 1 0 7.2H7z"/></svg>`,
  italic: `${SVG_OPEN}<path d="M10 5h7M7 19h7M14.5 5l-5 14"/></svg>`,
  strikethrough: `${SVG_OPEN}<path d="M5 12h14"/><path d="M8.2 8c.3-1.6 1.6-2.7 3.8-2.7 1.9 0 3.2.8 3.8 1.9M8.6 15.8c.5 1.5 1.8 2.4 3.7 2.4 2.1 0 3.5-.9 4-2.3"/></svg>`,
  inlineCode: `${SVG_OPEN}<path d="M9 7l-5 5 5 5M15 7l5 5-5 5"/></svg>`,
  quote: `${SVG_OPEN}<path d="M5 6v12"/><path d="M10 8h9M10 12h7M10 16h9"/></svg>`,
  bulletList: `${SVG_OPEN}<circle cx="5" cy="7" r="1.1" fill="currentColor" stroke="none"/><circle cx="5" cy="12" r="1.1" fill="currentColor" stroke="none"/><circle cx="5" cy="17" r="1.1" fill="currentColor" stroke="none"/><path d="M10 7h9M10 12h9M10 17h9"/></svg>`,
  orderedList: `${SVG_OPEN}<path d="M10 7h9M10 12h9M10 17h9"/><path d="M4 6.5l1.4-.8v4.6M4 13.6c.2-.7.8-1.1 1.5-1.1.8 0 1.4.5 1.4 1.2 0 .8-1.2 1.4-2.4 2.6h2.7"/></svg>`,
  codeBlock: `${SVG_OPEN}<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M9 10l-2 2 2 2M15 10l2 2-2 2"/></svg>`,
  link: `${SVG_OPEN}<path d="M10.2 13.8a3.8 3.8 0 0 0 5.4 0l3-3a3.8 3.8 0 0 0-5.4-5.4l-1.6 1.6"/><path d="M13.8 10.2a3.8 3.8 0 0 0-5.4 0l-3 3a3.8 3.8 0 0 0 5.4 5.4l1.6-1.6"/></svg>`,
  image: `${SVG_OPEN}<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.3" cy="9.6" r="1.4"/><path d="M21 15.5l-4.6-4.6L7 20"/></svg>`,
  table: `${SVG_OPEN}<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M9.5 5v14M15.5 5v14"/></svg>`,
  horizontalRule: `${SVG_OPEN}<path d="M4 12h16"/></svg>`,
}

function isActive(id: ToolbarActionId): boolean {
  return props.active?.has(id) === true
}
</script>

<template>
  <div :class="styles.toolbar" role="toolbar" aria-label="Markdown formatting" aria-orientation="horizontal">
    <template v-for="(group, index) in props.groups" :key="group.name">
      <span v-if="index > 0" :class="styles.separator" aria-hidden="true" />
      <div :class="styles.group" role="group" :aria-label="group.name">
        <button
          v-for="action in group.actions"
          :key="action.id"
          type="button"
          :class="[styles.button, { [styles.active]: isActive(action.id) }]"
          :title="action.title"
          :aria-label="action.title"
          :aria-pressed="isActive(action.id) ? 'true' : 'false'"
          :data-action="action.id"
          :disabled="props.disabled"
          @click="emit('execute', action.id)"
        >
          <span :class="styles.icon" aria-hidden="true" v-html="icons[action.id]" />
          <span :class="styles.tooltip" role="tooltip">
            <span>{{ action.name }}</span>
            <kbd v-if="action.shortcut" :class="styles.kbd">{{ formatShortcut(action.shortcut) }}</kbd>
          </span>
        </button>
      </div>
    </template>
  </div>
</template>
