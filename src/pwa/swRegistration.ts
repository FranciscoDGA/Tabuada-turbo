export interface SwStatusState {
  offlineReady: boolean;
  updateAvailable: boolean;
}

type SwListener = (state: SwStatusState) => void;

let currentState: SwStatusState = {
  offlineReady: false,
  updateAvailable: false,
};

const listeners = new Set<SwListener>();
let activeRegistration: ServiceWorkerRegistration | null = null;
let initialized = false;
let reloadOnControllerChange = false;

function notify(): void {
  for (const listener of listeners) {
    listener(currentState);
  }
}

function updateState(partial: Partial<SwStatusState>): void {
  const next: SwStatusState = {
    offlineReady: partial.offlineReady ?? currentState.offlineReady,
    updateAvailable: partial.updateAvailable ?? currentState.updateAvailable,
  };
  if (
    next.offlineReady === currentState.offlineReady &&
    next.updateAvailable === currentState.updateAvailable
  ) {
    return;
  }
  currentState = next;
  notify();
}

export function getSwStatusSnapshot(): SwStatusState {
  return currentState;
}

export function subscribeSwStatus(listener: SwListener): () => void {
  listeners.add(listener);
  listener(currentState);
  return () => {
    listeners.delete(listener);
  };
}

export function applySwUpdate(): void {
  if (!activeRegistration?.waiting) {
    return;
  }
  reloadOnControllerChange = true;
  activeRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
}

export function initServiceWorkerRegistration(): void {
  if (
    initialized ||
    !import.meta.env.PROD ||
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator)
  ) {
    return;
  }
  initialized = true;

  const register = async () => {
    try {
      const registration = await navigator.serviceWorker.register('/sw.js', {
        scope: '/',
      });
      activeRegistration = registration;

      if (registration.active && navigator.serviceWorker.controller) {
        updateState({ offlineReady: true });
      }
      if (registration.waiting) {
        updateState({ updateAvailable: true });
      }

      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) {
          return;
        }
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed') {
            if (navigator.serviceWorker.controller) {
              updateState({ updateAvailable: true });
            } else {
              updateState({ offlineReady: true });
            }
          }
        });
      });
    } catch {
      // Falha silenciosa caso o navegador ou contexto não permita Service Worker
    }
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    updateState({ offlineReady: true });
    if (reloadOnControllerChange) {
      reloadOnControllerChange = false;
      window.location.reload();
    }
  });

  if (document.readyState === 'complete') {
    void register();
  } else {
    window.addEventListener(
      'load',
      () => {
        void register();
      },
      { once: true },
    );
  }
}
