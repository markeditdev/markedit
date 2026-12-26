import { getActivePinia } from 'pinia'
import { useMarkeditStore } from './editor'

/**
 * Returns the shared store when a Pinia instance is active, otherwise `null`.
 * Standalone components (e.g. `MdPreview` without a surrounding editor) can
 * still be used without installing Pinia.
 */
export function tryUseMarkeditStore(): ReturnType<typeof useMarkeditStore> | null {
  return getActivePinia() ? useMarkeditStore() : null
}
