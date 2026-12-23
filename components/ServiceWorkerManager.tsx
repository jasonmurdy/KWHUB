import { useEffect } from 'react';

/**
 * Registers the offline PWA service worker in production environments.
 * Combined with Firestore persistentLocalCache, this allows field agents to
 * load the app shell and view/edit tasks even on weak or offline connections.
 */
const ServiceWorkerManager = () => {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    if (import.meta.env.DEV) return;

    const register = () => {
      navigator.serviceWorker.register('/sw.js').catch((err) => {
        console.warn('Service worker registration failed:', err);
      });
    };

    if (document.readyState === 'complete') {
      register();
    } else {
      window.addEventListener('load', register, { once: true });
      return () => window.removeEventListener('load', register);
    }
  }, []);

  return null;
};

export default ServiceWorkerManager;
