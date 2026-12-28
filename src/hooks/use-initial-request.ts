import { useEffect } from 'react'

// Coalesce development remounts and rapid filter changes before starting a
// network request. The caller supplies a stable, dependency-aware callback.
export function useInitialRequest(load: () => Promise<unknown> | undefined) {
  useEffect(() => {
    let active = true
    queueMicrotask(() => {
      if (active) void load()
    })
    return () => {
      active = false
    }
  }, [load])
}
