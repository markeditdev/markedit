import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref, shallowRef, type EffectScope } from 'vue'
import { estimateBlockHeight, useVirtualBlocks } from '../src/composables/useVirtualBlocks'
import type { PreviewBlock, ScrollMetrics } from '../src/types'

interface ContainerHandle {
  el: HTMLElement
  setScrollTop: (value: number) => void
  setClientHeight: (value: number) => void
  setScrollHeight: (value: number) => void
  fireScroll: () => void
}

function makeContainer(scrollHeight = 1000, clientHeight = 300): ContainerHandle {
  const el = document.createElement('div')
  document.body.appendChild(el)
  const state = { scrollTop: 0, scrollHeight, clientHeight }
  Object.defineProperty(el, 'scrollTop', {
    configurable: true,
    get: () => state.scrollTop,
    set: (value: number) => {
      state.scrollTop = value
    },
  })
  Object.defineProperty(el, 'scrollHeight', {
    configurable: true,
    get: () => state.scrollHeight,
  })
  Object.defineProperty(el, 'clientHeight', {
    configurable: true,
    get: () => state.clientHeight,
  })
  return {
    el,
    setScrollTop: (value) => {
      state.scrollTop = value
    },
    setClientHeight: (value) => {
      state.clientHeight = value
    },
    setScrollHeight: (value) => {
      state.scrollHeight = value
    },
    fireScroll: () => {
      el.dispatchEvent(new Event('scroll'))
    },
  }
}

function makeBlock(
  id: number,
  startLine: number,
  endLine: number,
  html = '<p>x</p>',
  textLength = 1,
): PreviewBlock {
  return { id, startLine, endLine, html, textLength, source: '' }
}

function makeBlocks(count: number): PreviewBlock[] {
  return Array.from({ length: count }, (_, index) =>
    makeBlock(index + 1, index * 2, index * 2 + 1),
  )
}

interface ResizeObserverRecord {
  callback: ResizeObserverCallback
  disconnect: ReturnType<typeof vi.fn>
}

let scope: EffectScope
let resizeObservers: ResizeObserverRecord[]

class FakeResizeObserver {
  private record: ResizeObserverRecord
  constructor(callback: ResizeObserverCallback) {
    this.record = { callback, disconnect: vi.fn() }
    resizeObservers.push(this.record)
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {
    this.record.disconnect()
  }
}

beforeEach(() => {
  scope = effectScope()
  resizeObservers = []
  vi.stubGlobal('ResizeObserver', FakeResizeObserver)
})

afterEach(() => {
  scope.stop()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function setup(options: {
  blocks?: PreviewBlock[]
  container?: HTMLElement | null
  overscan?: number
  onScroll?: (metrics: ScrollMetrics) => void
}) {
  const blocks = shallowRef<PreviewBlock[]>(options.blocks ?? makeBlocks(10))
  const container = ref<HTMLElement | null>(options.container ?? null)
  const api = scope.run(() =>
    useVirtualBlocks({
      blocks,
      container,
      overscan: options.overscan,
      onScroll: options.onScroll,
    }),
  )!
  return { blocks, container, api }
}

describe('estimateBlockHeight', () => {
  it('estimates code blocks, rules and prose from source lines and text length', () => {
    expect(estimateBlockHeight(makeBlock(1, 0, 3, '<pre><code>x</code></pre>'))).toBe(133)
    expect(estimateBlockHeight(makeBlock(1, 4, 4, '<pre><code>x</code></pre>'))).toBe(91)
    expect(estimateBlockHeight(makeBlock(1, 0, 1, '<hr>'))).toBe(44)
    expect(estimateBlockHeight(makeBlock(1, 0, 0, '<p>hello</p>', 10))).toBe(54)
    expect(estimateBlockHeight(makeBlock(1, 0, 1, '<p>long</p>', 200))).toBe(132)
    expect(estimateBlockHeight(makeBlock(1, 0, 3, '<p></p>', 0))).toBe(106)
  })
})

describe('useVirtualBlocks', () => {
  it('computes visible blocks and total height from estimates', async () => {
    const wrapper = makeContainer(1000, 300)
    const onScroll = vi.fn()
    const { blocks, api } = setup({ container: wrapper.el, overscan: 0, onScroll })
    await nextTick()

    expect(api.totalHeight.value).toBe(540)
    expect(api.visibleBlocks.value.map((item) => item.index)).toEqual([0, 1, 2, 3, 4, 5])
    expect(api.visibleBlocks.value[1]).toEqual({
      block: blocks.value[1],
      index: 1,
      top: 54,
    })
    expect(api.visibleBlocks.value[0]?.top).toBe(0)

    wrapper.setScrollTop(270)
    wrapper.fireScroll()
    expect(onScroll).toHaveBeenCalledWith({ scrollTop: 270, scrollHeight: 1000, clientHeight: 300 })
    expect(api.visibleBlocks.value.map((item) => item.index)).toEqual([5, 6, 7, 8, 9])
    expect(api.visibleBlocks.value[0]?.top).toBe(270)
  })

  it('subscribes to scroll metrics and isolates listener errors', async () => {
    const wrapper = makeContainer(1000, 300)
    const { api } = setup({ container: wrapper.el, overscan: 0 })
    await nextTick()

    const received: ScrollMetrics[] = []
    const offFirst = api.subscribeScroll((metrics) => received.push(metrics))
    const offBad = api.subscribeScroll(() => {
      throw new Error('listener failure')
    })
    const offThird = api.subscribeScroll((metrics) => received.push({ ...metrics }))

    wrapper.setScrollTop(120)
    wrapper.fireScroll()
    expect(received).toHaveLength(2)
    expect(received[0]).toEqual({ scrollTop: 120, scrollHeight: 1000, clientHeight: 300 })

    offFirst()
    offThird()
    wrapper.setScrollTop(180)
    wrapper.fireScroll()
    expect(received).toHaveLength(2)
    offBad()
  })

  it('updates the viewport height from ResizeObserver', async () => {
    const wrapper = makeContainer(1000, 300)
    const { api } = setup({ container: wrapper.el, overscan: 0 })
    await nextTick()
    expect(api.visibleBlocks.value).toHaveLength(6)
    expect(resizeObservers).toHaveLength(1)

    wrapper.setClientHeight(150)
    resizeObservers[0]!.callback([], {} as ResizeObserver)
    expect(api.visibleBlocks.value.map((item) => item.index)).toEqual([0, 1, 2])
  })

  it('measures blocks and anchors the viewport when blocks above change height', async () => {
    const wrapper = makeContainer(1000, 300)
    const { api } = setup({ container: wrapper.el, overscan: 0 })
    await nextTick()

    // Non-positive heights are ignored.
    api.setBlockHeight(1, 0)
    api.setBlockHeight(1, -10)
    expect(api.totalHeight.value).toBe(540)

    wrapper.setScrollTop(300)
    wrapper.fireScroll()
    expect(api.visibleBlocks.value[0]?.index).toBe(5)

    // Grow block 0 by 100px: blocks above the anchor shift the scroll position
    // so the previously anchored block stays put.
    api.setBlockHeight(1, 154)
    expect(api.totalHeight.value).toBe(640)
    expect(wrapper.el.scrollTop).toBe(400)
    expect(api.visibleBlocks.value[0]?.index).toBe(5)
    expect(api.visibleBlocks.value[0]?.top).toBe(370)

    // Setting an almost identical height does nothing; heights round to 0.5px.
    api.setBlockHeight(1, 154.2)
    expect(api.totalHeight.value).toBe(640)
    api.setBlockHeight(1, 154.3)
    expect(api.totalHeight.value).toBe(640.5)
    api.setBlockHeight(1, 154.4)
    expect(api.totalHeight.value).toBe(640.5)
  })

  it('clamps scroll compensation to the scrollable range', async () => {
    const wrapper = makeContainer(400, 300) // max scrollTop = 100
    const { api } = setup({ container: wrapper.el, overscan: 0 })
    await nextTick()

    wrapper.setScrollTop(120)
    wrapper.fireScroll()
    api.setBlockHeight(1, 154)
    expect(wrapper.el.scrollTop).toBe(100)
    expect(api.totalHeight.value).toBe(640)
  })

  it('drops cached heights when the block list changes', async () => {
    const wrapper = makeContainer(1000, 300)
    const { blocks, api } = setup({ container: wrapper.el, overscan: 0 })
    await nextTick()

    api.setBlockHeight(1, 200)
    expect(api.totalHeight.value).toBe(686)

    blocks.value = Array.from({ length: 5 }, (_, index) =>
      makeBlock(100 + index, index * 2, index * 2 + 1),
    )
    expect(api.totalHeight.value).toBe(270)
    expect(api.visibleBlocks.value).toHaveLength(5)

    blocks.value = []
    expect(api.totalHeight.value).toBe(0)
    expect(api.visibleBlocks.value).toEqual([])
  })

  it('maps source lines to block offsets and scrolls to them', async () => {
    const wrapper = makeContainer(1000, 300)
    const blocks = [
      makeBlock(1, 0, 2),
      makeBlock(2, 2, 5),
      makeBlock(3, 5, 6),
    ]
    const { api } = setup({ blocks, container: wrapper.el, overscan: 0 })
    await nextTick()

    // Heights: 80, 106, 54 -> offsets 0, 80, 186, total 240.
    expect(api.totalHeight.value).toBe(240)
    expect(api.getLineTop(0)).toBe(0)
    expect(api.getLineTop(1)).toBe(0)
    expect(api.getLineTop(2)).toBe(80)
    expect(api.getLineTop(4)).toBe(80)
    expect(api.getLineTop(5)).toBe(186)
    expect(api.getLineTop(999)).toBe(186)

    api.scrollToLine(2)
    expect(wrapper.el.scrollTop).toBe(72)
    expect(api.visibleBlocks.value.some((item) => item.index === 2)).toBe(true)

    // Target is clamped to the maximum scroll offset.
    wrapper.setScrollHeight(400) // maxTop = 100
    api.scrollToLine(5)
    expect(wrapper.el.scrollTop).toBe(100)

    blocks.length = 0
    const emptyWrapper = makeContainer()
    const empty = setup({ blocks: [], container: emptyWrapper.el, overscan: 0 })
    await nextTick()
    expect(empty.api.getLineTop(0)).toBe(0)
    empty.api.scrollToLine(0)
    expect(emptyWrapper.el.scrollTop).toBe(0)
  })

  it('does nothing without a container and re-binds when it changes', async () => {
    const { container, api, blocks } = setup({ container: null, overscan: 0 })
    blocks.value = makeBlocks(3)
    await nextTick()
    expect(api.totalHeight.value).toBe(162)
    api.scrollToLine(0)

    const first = makeContainer(500, 200)
    container.value = first.el
    await nextTick()
    expect(resizeObservers).toHaveLength(1)
    first.setScrollTop(54)
    first.fireScroll()
    expect(api.visibleBlocks.value[0]?.index).toBe(1)

    container.value = null
    await nextTick()
    expect(resizeObservers[0]?.disconnect).toHaveBeenCalledOnce()

    const second = makeContainer(500, 200)
    container.value = second.el
    await nextTick()
    expect(resizeObservers).toHaveLength(2)
    second.setScrollTop(108)
    second.fireScroll()
    expect(api.visibleBlocks.value[0]?.index).toBe(2)

    scope.stop()
    expect(resizeObservers[1]?.disconnect).toHaveBeenCalledOnce()
  })
})
