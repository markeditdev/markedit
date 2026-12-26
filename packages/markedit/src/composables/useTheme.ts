import { computed, ref, toValue, watch, watchEffect, type ComputedRef, type MaybeRefOrGetter } from 'vue'
import { tryUseMarkeditStore } from '../stores/context'
import type { ResolvedTheme, ThemeMode } from '../types'

const STORAGE_KEY = 'markedit-theme'
const fallbackMode = ref<ThemeMode>('light')
let initializedFromStorage = false

function readStoredMode(): ThemeMode | null {
  if (typeof window === 'undefined') return null
  try {
    const value = window.localStorage.getItem(STORAGE_KEY)
    return value === 'light' || value === 'dark' || value === 'auto' ? value : null
  } catch {
    return null
  }
}

export interface UseThemeOptions {
  /** Element that receives `data-markedit-theme`. Defaults to `<html>`. */
  target?: MaybeRefOrGetter<HTMLElement | null | undefined>
  /** Controlled theme mode. While defined it overrides the stored mode. */
  mode?: MaybeRefOrGetter<ThemeMode | undefined>
}

export interface UseThemeReturn {
  mode: ComputedRef<ThemeMode>
  resolved: ComputedRef<ResolvedTheme>
  isDark: ComputedRef<boolean>
  setMode: (mode: ThemeMode) => void
  toggle: () => void
}

/**
 * Runtime theme switching built on CSS variables. Applies
 * `data-markedit-theme="light|dark"` to the target element and tracks the
 * `auto` mode through `prefers-color-scheme`.
 */
export function useTheme(options: UseThemeOptions = {}): UseThemeReturn {
  const store = tryUseMarkeditStore()

  if (!initializedFromStorage) {
    initializedFromStorage = true
    const stored = readStoredMode()
    if (stored) {
      if (store) store.themeMode = stored
      else fallbackMode.value = stored
    }
  }

  const mode = computed<ThemeMode>(() => store?.themeMode ?? fallbackMode.value)
  const systemDark = ref(false)

  function setMode(next: ThemeMode): void {
    if (store) store.themeMode = next
    else fallbackMode.value = next
    if (typeof window === 'undefined') return
    try {
      window.localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Storage can be blocked (private mode, sandboxed iframes).
    }
  }

  if (options.mode !== undefined) {
    watch(
      () => toValue(options.mode),
      (next) => {
        if (next) setMode(next)
      },
      { immediate: true },
    )
  }

  watchEffect((onCleanup) => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    systemDark.value = query.matches
    const listener = (event: MediaQueryListEvent): void => {
      systemDark.value = event.matches
    }
    query.addEventListener('change', listener)
    onCleanup(() => query.removeEventListener('change', listener))
  })

  const resolved = computed<ResolvedTheme>(() =>
    mode.value === 'auto' ? (systemDark.value ? 'dark' : 'light') : mode.value,
  )
  const isDark = computed(() => resolved.value === 'dark')

  const hasExplicitTarget = options.target !== undefined
  watchEffect(() => {
    const target = hasExplicitTarget
      ? (toValue(options.target) ?? null)
      : (typeof document !== 'undefined' ? document.documentElement : null)
    if (!target) return
    target.setAttribute('data-markedit-theme', resolved.value)
    target.style.colorScheme = resolved.value
  })

  function toggle(): void {
    setMode(resolved.value === 'dark' ? 'light' : 'dark')
  }

  return { mode, resolved, isDark, setMode, toggle }
}
