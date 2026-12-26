/**
 * Lightweight timing probe used by `scripts/benchmark.mjs`.
 * Records when the editor DOM and the first rendered preview blocks appear,
 * relative to the page time origin (`performance.now()`).
 */
export interface BenchProbe {
  startedAt: number
  editorReadyAt: number | null
  firstRenderAt: number | null
}

declare global {
  interface Window {
    __markeditBench?: BenchProbe
  }
}

export function installBenchProbe(): void {
  const probe: BenchProbe = {
    startedAt: performance.now(),
    editorReadyAt: null,
    firstRenderAt: null,
  }
  window.__markeditBench = probe

  let editorRecorded = false
  const tick = (): void => {
    if (!editorRecorded && document.querySelector('.markedit .cm-content')) {
      editorRecorded = true
      probe.editorReadyAt = performance.now()
    }
    const preview = document.querySelector('.markedit-preview')
    const total = Number(preview?.getAttribute('data-total-blocks') ?? '0')
    const rendered = Number(preview?.getAttribute('data-rendered-blocks') ?? '0')
    if (total > 0 && rendered > 0) {
      probe.firstRenderAt = performance.now()
      return
    }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
