const recoveryKey = 'cliently:chunk-recovery';
const cooldownMs = 60_000;

/** Recover old tabs after deployments replace their lazy-loaded JavaScript files. */
export function installChunkRecovery(reload = () => window.location.reload()): () => void {
  const recover = (event: Event) => {
    if (navigator.onLine === false) return;
    try {
      const previous = sessionStorage.getItem(recoveryKey);
      if (previous && Date.now() - Number(previous) < cooldownMs) return;
      // Persist before reloading so a broken deployment cannot create a reload loop.
      sessionStorage.setItem(recoveryKey, String(Date.now()));
    } catch {
      // Without session storage, leave the error for the page's recovery screen.
      return;
    }
    event.preventDefault();
    reload();
  };
  window.addEventListener('vite:preloadError', recover);
  return () => window.removeEventListener('vite:preloadError', recover);
}
