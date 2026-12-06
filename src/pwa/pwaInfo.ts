import { useEffect, useState } from 'react';
import {
  applySwUpdate,
  getSwStatusSnapshot,
  initServiceWorkerRegistration,
  subscribeSwStatus,
  type SwStatusState,
} from './swRegistration';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt: () => Promise<void>;
}

export interface PwaStatus {
  isStandalone: boolean;
  isOnline: boolean;
  canInstall: boolean;
  offlineReady: boolean;
  updateAvailable: boolean;
  triggerInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  applyUpdate: () => void;
}

function checkIsStandalone(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const matchStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const navigatorWithStandalone = window.navigator as Navigator & { standalone?: boolean };
  return Boolean(matchStandalone || navigatorWithStandalone.standalone);
}

export function usePwaStatus(): PwaStatus {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(() => checkIsStandalone());
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [swState, setSwState] = useState<SwStatusState>(() => getSwStatusSnapshot());

  useEffect(() => {
    initServiceWorkerRegistration();
    const unsubscribeSw = subscribeSwStatus(setSwState);

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
    };

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)')
        : null;
    const handleMediaChange = () => {
      setIsStandalone(checkIsStandalone());
    };
    mediaQuery?.addEventListener('change', handleMediaChange);

    return () => {
      unsubscribeSw();
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      mediaQuery?.removeEventListener('change', handleMediaChange);
    };
  }, []);

  const triggerInstall = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) {
      return 'unavailable';
    }
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      return choice.outcome;
    } catch {
      return 'unavailable';
    }
  };

  return {
    isStandalone,
    isOnline,
    canInstall: deferredPrompt !== null && !isStandalone,
    offlineReady: swState.offlineReady,
    updateAvailable: swState.updateAvailable,
    triggerInstall,
    applyUpdate: applySwUpdate,
  };
}
