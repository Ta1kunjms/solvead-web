/** Asks the service worker to drop cached data (call on sign-out; devices may be shared). */
export function clearClientCaches() {
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: "solvead:clear-cache" });
  } catch {
    // ignore
  }
}
