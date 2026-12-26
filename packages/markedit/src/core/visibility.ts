/**
 * Runs `callback` once `el` intersects the viewport (clipped by `root` when
 * provided). Falls back to running immediately when IntersectionObserver is
 * unavailable. Returns a cleanup function.
 */
export function observeVisibility(
  el: Element,
  root: Element | null,
  callback: () => void | Promise<void>,
): () => void {
  if (typeof IntersectionObserver === 'undefined') {
    try {
      const result = callback()
      if (result && typeof (result as Promise<void>).then === 'function') {
        void (result as Promise<void>).catch((error) => {
          console.error('[markedit] visibility callback failed', error)
        })
      }
    } catch (error) {
      console.error('[markedit] visibility callback failed', error)
    }
    return () => {}
  }

  let fired = false
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting || fired) continue
        fired = true
        observer.disconnect()
        try {
          const result = callback()
          if (result && typeof (result as Promise<void>).then === 'function') {
            void (result as Promise<void>).catch((error) => {
              console.error('[markedit] visibility callback failed', error)
            })
          }
        } catch (error) {
          console.error('[markedit] visibility callback failed', error)
        }
      }
    },
    { root: root ?? null, rootMargin: '0px', threshold: 0 },
  )
  observer.observe(el)
  return () => observer.disconnect()
}
