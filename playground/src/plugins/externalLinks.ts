import type { MarkeditPlugin } from '@markedits/markedit'

/**
 * Example plugin: opens external links in a new tab and adds `rel="noopener"`.
 * Uses `onBlockMount` so it works in both the worker and local engine modes.
 */
export function externalLinksPlugin(): MarkeditPlugin {
  return {
    name: 'playground-external-links',
    onBlockMount(el) {
      const links = el.querySelectorAll<HTMLAnchorElement>('a[href]')
      for (const link of links) {
        const href = link.getAttribute('href') ?? ''
        if (/^https?:\/\//i.test(href)) {
          link.setAttribute('target', '_blank')
          link.setAttribute('rel', 'noopener noreferrer')
        }
      }
    },
  }
}
