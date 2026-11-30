import { create } from 'zustand';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type Platform = 'ios' | 'android' | 'desktop';

interface InstallState {
  deferred: BeforeInstallPromptEvent | null;
  installed: boolean;
  platform: Platform;
  isIOSSafari: boolean;
}

function detect(): Pick<InstallState, 'platform' | 'isIOSSafari' | 'installed'> {
  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /android/i.test(ua);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  return {
    platform: ios ? 'ios' : android ? 'android' : 'desktop',
    isIOSSafari: ios && /safari/i.test(ua) && !/crios|fxios|edgios/i.test(ua),
    installed: standalone,
  };
}

export const useInstall = create<InstallState>(() => ({ deferred: null, ...detect() }));

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  useInstall.setState({ deferred: e as BeforeInstallPromptEvent });
});
window.addEventListener('appinstalled', () => useInstall.setState({ installed: true, deferred: null }));
window.matchMedia('(display-mode: standalone)').addEventListener('change', (e) => {
  if (e.matches) useInstall.setState({ installed: true });
});

export async function promptInstall(): Promise<boolean> {
  const { deferred } = useInstall.getState();
  if (!deferred) return false;
  await deferred.prompt();
  const choice = await deferred.userChoice;
  useInstall.setState({ deferred: null, installed: choice.outcome === 'accepted' });
  return choice.outcome === 'accepted';
}

/** Mostrar o botão "Instalar app"? (esconde se já instalado) */
export function useCanShowInstall() {
  const { installed, deferred, platform } = useInstall();
  if (installed) return false;
  return !!deferred || platform === 'ios';
}
