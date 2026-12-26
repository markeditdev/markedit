import { afterEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { setActivePinia } from 'pinia'

interface FakeMediaQuery {
  setMatches: (value: boolean) => void
  listenerCount: () => number
}

const originalMatchMedia = window.matchMedia
const originalStorage = window.localStorage

function installMatchMedia(initial: boolean): FakeMediaQuery {
  let matches = initial
  const listeners = new Set<(event: MediaQueryListEvent) => void>()
  const query = {
    get matches() {
      return matches
    },
    media: '(prefers-color-scheme: dark)',
    onchange: null,
    addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.add(listener)
    },
    removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.delete(listener)
    },
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => true,
  }
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn(() => query as unknown as MediaQueryList),
  })
  return {
    setMatches(value: boolean) {
      matches = value
      for (const listener of listeners) {
        listener({ matches: value } as MediaQueryListEvent)
      }
    },
    listenerCount: () => listeners.size,
  }
}

async function loadTheme() {
  vi.resetModules()
  return import('../src/composables/useTheme')
}

afterEach(() => {
  Object.defineProperty(window, 'localStorage', { configurable: true, value: originalStorage })
  originalStorage.clear()
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: originalMatchMedia,
  })
  vi.restoreAllMocks()
})

describe('useTheme', () => {
  it('applies the resolved theme to an explicit target element', async () => {
    window.localStorage.setItem('markedit-theme', 'dark')
    const media = installMatchMedia(false)
    const { useTheme } = await loadTheme()

    const target = document.createElement('div')
    const scope = effectScope()
    const theme = scope.run(() => useTheme({ target: ref(target) }))!

    expect(theme.mode.value).toBe('dark')
    expect(theme.resolved.value).toBe('dark')
    expect(theme.isDark.value).toBe(true)
    expect(target.getAttribute('data-markedit-theme')).toBe('dark')
    expect(target.style.colorScheme).toBe('dark')

    theme.toggle()
    expect(theme.mode.value).toBe('light')
    expect(theme.resolved.value).toBe('light')
    await nextTick()
    expect(target.getAttribute('data-markedit-theme')).toBe('light')
    expect(window.localStorage.getItem('markedit-theme')).toBe('light')
    scope.stop()
    expect(media.listenerCount()).toBe(0)
  })

  it('follows prefers-color-scheme in auto mode', async () => {
    const media = installMatchMedia(true)
    const { useTheme } = await loadTheme()

    const scope = effectScope()
    const theme = scope.run(() => useTheme())!

    expect(theme.mode.value).toBe('light')
    theme.setMode('auto')
    expect(theme.resolved.value).toBe('dark')
    expect(theme.isDark.value).toBe(true)
    await nextTick()
    expect(document.documentElement.getAttribute('data-markedit-theme')).toBe('dark')

    media.setMatches(false)
    expect(theme.resolved.value).toBe('light')
    expect(theme.isDark.value).toBe(false)
    await nextTick()
    expect(document.documentElement.getAttribute('data-markedit-theme')).toBe('light')

    theme.toggle()
    expect(theme.mode.value).toBe('dark')
    expect(theme.resolved.value).toBe('dark')
    scope.stop()
  })

  it('supports a controlled mode reference and ignores invalid stored values', async () => {
    window.localStorage.setItem('markedit-theme', 'neon')
    installMatchMedia(false)
    const { useTheme } = await loadTheme()

    const controlled = ref<'light' | 'dark' | 'auto' | undefined>('dark')
    const scope = effectScope()
    const theme = scope.run(() => useTheme({ mode: controlled }))!
    expect(theme.mode.value).toBe('dark')
    expect(theme.resolved.value).toBe('dark')

    controlled.value = 'auto'
    await Promise.resolve()
    expect(theme.mode.value).toBe('auto')
    expect(theme.resolved.value).toBe('light')

    // `undefined` switches off the controlled override without touching the mode.
    controlled.value = undefined
    await Promise.resolve()
    expect(theme.mode.value).toBe('auto')
    scope.stop()
  })

  it('shares the mode through the Pinia store when available', async () => {
    vi.resetModules()
    const { createPinia, setActivePinia } = await import('pinia')
    const { useTheme } = await import('../src/composables/useTheme')
    const { useMarkeditStore } = await import('../src/stores/editor')
    setActivePinia(createPinia())
    installMatchMedia(false)

    const scope = effectScope()
    const theme = scope.run(() => useTheme())!
    const store = useMarkeditStore()
    expect(theme.mode.value).toBe('light')

    theme.setMode('dark')
    expect(store.themeMode).toBe('dark')
    expect(theme.isDark.value).toBe(true)

    store.themeMode = 'auto'
    expect(theme.mode.value).toBe('auto')
    scope.stop()
  })

  it('tolerates blocked localStorage and missing matchMedia', async () => {
    setActivePinia(undefined)
    const getItem = vi.fn(() => {
      throw new Error('blocked')
    })
    const setItem = vi.fn(() => {
      throw new Error('blocked')
    })
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: { getItem, setItem },
    })
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: undefined,
    })
    const { useTheme } = await loadTheme()

    const scope = effectScope()
    const theme = scope.run(() => useTheme())!
    expect(theme.mode.value).toBe('light')
    expect(theme.resolved.value).toBe('light')

    expect(() => theme.setMode('dark')).not.toThrow()
    expect(theme.resolved.value).toBe('dark')
    expect(theme.isDark.value).toBe(true)
    expect(getItem).toHaveBeenCalled()
    expect(setItem).toHaveBeenCalledWith('markedit-theme', 'dark')

    theme.setMode('light')
    expect(theme.mode.value).toBe('light')
    scope.stop()
  })
})
