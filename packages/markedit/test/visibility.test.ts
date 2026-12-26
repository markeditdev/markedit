import { afterEach, describe, expect, it, vi } from 'vitest'
import { observeVisibility } from '../src/core/visibility'

interface FakeObserver {
  callback: IntersectionObserverCallback
  observed: Element[]
  root: Element | null
  disconnected: boolean
  trigger: (isIntersecting: boolean) => void
}

const originalIntersectionObserver = globalThis.IntersectionObserver

function installFakeObserver(): FakeObserver[] {
  const observers: FakeObserver[] = []
  class Fake {
    root: Element | null
    rootMargin: string
    thresholds: readonly number[]

    constructor(
      private readonly callback: IntersectionObserverCallback,
      options?: IntersectionObserverInit,
    ) {
      this.root = (options?.root as Element | null) ?? null
      this.rootMargin = options?.rootMargin ?? '0px'
      this.thresholds = options?.threshold ? [options.threshold as number] : [0]
      observers.push({
        callback: this.callback,
        observed: [],
        root: this.root,
        disconnected: false,
        trigger: (isIntersecting: boolean) => {
          this.callback(
            [{ isIntersecting } as IntersectionObserverEntry],
            this as unknown as IntersectionObserver,
          )
        },
      })
    }

    observe(el: Element): void {
      observers[observers.length - 1]!.observed.push(el)
    }

    unobserve(): void {}

    disconnect(): void {
      const entry = observers.find((item) => item.callback === this.callback)
      if (entry) entry.disconnected = true
    }

    takeRecords(): IntersectionObserverEntry[] {
      return []
    }
  }
  globalThis.IntersectionObserver = Fake as unknown as typeof IntersectionObserver
  return observers
}

afterEach(() => {
  globalThis.IntersectionObserver = originalIntersectionObserver
  vi.restoreAllMocks()
})

describe('observeVisibility', () => {
  it('fires once when the element intersects and disconnects', () => {
    const observers = installFakeObserver()
    const callback = vi.fn()
    const el = document.createElement('div')
    const root = document.createElement('div')
    const cleanup = observeVisibility(el, root, callback)
    expect(observers).toHaveLength(1)
    expect(observers[0]?.observed).toEqual([el])
    expect(observers[0]?.root).toBe(root)

    observers[0]!.trigger(false)
    expect(callback).not.toHaveBeenCalled()
    observers[0]!.trigger(true)
    expect(callback).toHaveBeenCalledOnce()
    expect(observers[0]?.disconnected).toBe(true)
    observers[0]!.trigger(true)
    expect(callback).toHaveBeenCalledOnce()
    cleanup()
  })

  it('cleans up observers before they fire', () => {
    const observers = installFakeObserver()
    const cleanup = observeVisibility(document.createElement('div'), null, () => {})
    cleanup()
    expect(observers[0]?.disconnected).toBe(true)
  })

  it('runs async callbacks immediately when IntersectionObserver is unavailable', async () => {
    // @ts-expect-error simulate unsupported environment
    delete globalThis.IntersectionObserver
    const callback = vi.fn(async () => {})
    observeVisibility(document.createElement('div'), null, callback)
    expect(callback).toHaveBeenCalledOnce()

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    observeVisibility(document.createElement('div'), null, () => {
      throw new Error('sync boom')
    })
    expect(errorSpy).toHaveBeenCalled()

    observeVisibility(document.createElement('div'), null, async () => {
      throw new Error('async boom')
    })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(errorSpy).toHaveBeenCalledTimes(2)
  })
})
