import * as React from "react"

const MOBILE_BREAKPOINT = 768

const media = () => window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
function subscribe(notify: () => void) {
  const query = media()
  query.addEventListener('change', notify)
  return () => query.removeEventListener('change', notify)
}

export function useIsMobile() {
  const isMobile = React.useSyncExternalStore(subscribe, () => media().matches, () => false)
  return !!isMobile
}
