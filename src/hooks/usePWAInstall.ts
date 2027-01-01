import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type OrientationLockable = ScreenOrientation & {
  lock?: (orientation: 'portrait' | 'landscape' | 'any') => Promise<void>;
  unlock?: () => void;
};

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isLandscape, setIsLandscape] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= window.innerHeight : true
  );
  const [orientationHint, setOrientationHint] = useState<string | null>(null);

  useEffect(() => {
    const checkStandalone = () =>
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    setIsInstalled(checkStandalone());

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const updateOrient = () => {
      setIsLandscape(window.innerWidth >= window.innerHeight);
    };
    updateOrient();

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    const onFullscreenChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    window.addEventListener('resize', updateOrient);
    window.addEventListener('orientationchange', updateOrient);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);
    onFullscreenChange();

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
      window.removeEventListener('resize', updateOrient);
      window.removeEventListener('orientationchange', updateOrient);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', onFullscreenChange);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  const toggleFullscreen = async (): Promise<void> => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void>;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };
    try {
      if (document.fullscreenElement || doc.webkitFullscreenElement) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      } else {
        if (root.requestFullscreen) await root.requestFullscreen();
        else if (root.webkitRequestFullscreen) await root.webkitRequestFullscreen();
      }
    } catch {
      // Browser may block fullscreen in certain iframe/mobile contexts
    }
  };

  const toggleOrientation = async (): Promise<void> => {
    const target: 'landscape' | 'portrait' = isLandscape ? 'portrait' : 'landscape';
    setOrientationHint(null);
    const orientation = window.screen?.orientation as OrientationLockable | undefined;
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };
    const doc = document as Document & { webkitFullscreenElement?: Element | null };

    // Android Chrome requires fullscreen before allowing programmatic orientation lock
    if (!(document.fullscreenElement || doc.webkitFullscreenElement)) {
      try {
        if (root.requestFullscreen) await root.requestFullscreen();
        else if (root.webkitRequestFullscreen) await root.webkitRequestFullscreen();
      } catch {
        // Proceed anyway to try orientation.lock directly
      }
    }

    if (orientation?.lock) {
      try {
        await orientation.lock(target);
        setIsLandscape(target === 'landscape');
        return;
      } catch {
        setOrientationHint(
          target === 'landscape'
            ? 'ফোনটি আড়াআড়ি (Landscape) ঘোরাও — ব্রাউজার অটো-রোটেট লক করতে দেয়নি।'
            : 'ফোনটি খাড়া (Portrait) ঘোরাও — ব্রাউজার অটো-রোটেট লক করতে দেয়নি।'
        );
        window.setTimeout(() => setOrientationHint(null), 3500);
        return;
      }
    }

    setOrientationHint(
      target === 'landscape'
        ? 'ফোনটি আড়াআড়ি (Landscape) ঘোরাও।'
        : 'ফোনটি খাড়া (Portrait) ঘোরাও।'
    );
    window.setTimeout(() => setOrientationHint(null), 3500);
  };

  const canFullscreen =
    typeof document !== 'undefined' &&
    Boolean(
      document.documentElement.requestFullscreen ||
        (document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> })
          .webkitRequestFullscreen
    );

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
    isFullscreen,
    canFullscreen,
    toggleFullscreen,
    isLandscape,
    toggleOrientation,
    orientationHint,
  };
}
