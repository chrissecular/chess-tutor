/**
 * Each update to the site replaces its files. An app left open since before one asks for files that are gone,
 * and gets the home page back in their place. Loading the page again fetches the new version.
 */
const KEY = 'chess-tutor:reopened'
/** Still failing this soon after a reload, another one won't help. */
const AGAIN = 60_000

/** Whether to load the page again by itself. `last` is when that was last done. */
export const shouldReopen = (last: number, now: number) => now - last > AGAIN

/** Loads the page again, but only if the site answers: offline, a reload would swap the app for an error page. */
export async function reopen(): Promise<void> {
  try {
    if ((await fetch(location.pathname, { method: 'HEAD', cache: 'no-store' })).ok) location.reload()
  } catch {
    // Offline. What's on the screen is worth more than a reload.
  }
}

export function watchUpdates() {
  addEventListener('vite:preloadError', () => {
    try {
      if (!shouldReopen(Number(sessionStorage.getItem(KEY)), Date.now())) return
      sessionStorage.setItem(KEY, String(Date.now()))
    } catch {
      // Nowhere to note it down, so it could go round and round. The button still works.
      return
    }
    void reopen()
  })
}
