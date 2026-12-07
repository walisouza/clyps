// App instalável (PWA): registra o service worker e guarda o convite de instalação do navegador.
import { useEffect, useState } from 'react';

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

let deferred: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

export function isStandalone() {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** iPhone/iPad não têm botão de instalar: é pelo Compartilhar > Adicionar à Tela de Início. */
export function isIOS() {
  const ua = navigator.userAgent;
  return /iphone|ipad|ipod/i.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

export function setupPwa() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallPrompt;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    notify();
  });
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }
}

export function useInstall() {
  const [, force] = useState(0);
  useEffect(() => {
    const fn = () => force((n) => n + 1);
    listeners.add(fn);
    return () => void listeners.delete(fn);
  }, []);
  const standalone = isStandalone();
  return {
    /** Chrome, Edge e Android: o navegador abre a janela de instalação. */
    canPrompt: !standalone && deferred !== null,
    /** iPhone/iPad no Safari: mostramos o passo a passo. */
    needsIOSHelp: !standalone && deferred === null && isIOS(),
    async install() {
      if (!deferred) return false;
      const ev = deferred;
      deferred = null;
      await ev.prompt();
      const { outcome } = await ev.userChoice;
      notify();
      return outcome === 'accepted';
    },
  };
}

/** Link recebido pelo "Compartilhar" do celular (YouTube, Instagram…), se houver. */
export function sharedLink(search: string) {
  const q = new URLSearchParams(search);
  for (const key of ['url', 'text', 'title']) {
    const m = q.get(key)?.match(/https?:\/\/\S+/i);
    if (m) return m[0];
  }
  return null;
}
