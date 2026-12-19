// Registers the service worker of the built game (PBI-46). Not in development: Vite serves the files itself there, and a
// cached copy would hide every change.
export function registerServiceWorker(
  nav: Pick<Navigator, 'serviceWorker'> | Partial<Pick<Navigator, 'serviceWorker'>> = navigator,
  production = import.meta.env.PROD,
  win: Pick<Window, 'addEventListener'> = window,
  doc: Pick<Document, 'readyState'> = document,
): boolean {
  if (!production || !nav.serviceWorker) return false;
  const worker = nav.serviceWorker;
  const register = () => {
    worker.register('/sw.js').catch((error: unknown) => {
      console.warn('The service worker could not be registered; the game works without it.', error);
    });
  };
  // After the page has loaded, so caching the files does not slow the first start
  if (doc.readyState === 'complete') register();
  else win.addEventListener('load', register);
  return true;
}
