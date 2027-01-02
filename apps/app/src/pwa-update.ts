import { useSyncExternalStore } from 'react';
import { registerSW } from 'virtual:pwa-register';

type UpdateState = 'idle' | 'ready' | 'applying';
let state: UpdateState = 'idle';
let registration: ServiceWorkerRegistration | undefined;
let requested = false;
let started = false;
let lastCheck = 0;
const listeners = new Set<() => void>();

function setState(next: UpdateState) {
  if (next === state) return;
  state = next;
  listeners.forEach((listener) => listener());
}

function markReady() {
  if (state !== 'applying') setState('ready');
}

export function initializePwaUpdate() {
  if (started || !('serviceWorker' in navigator)) return;
  started = true;
  let controller = navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    const next = navigator.serviceWorker.controller;
    if (requested && next) {
      // WebKit can announce controllerchange while the worker is still
      // activating. Reloading at that instant can strand activation.
      const reloadWhenActivated = () => {
        if (next.state !== 'activated') return;
        next.removeEventListener('statechange', reloadWhenActivated);
        if (requested) window.location.reload();
        else markReady();
      };
      next.addEventListener('statechange', reloadWhenActivated);
      reloadWhenActivated();
    } else if (controller && next && next !== controller) {
      // A different tab accepted the update; never reload an active game or form.
      markReady();
    }
    controller = next;
  });
  const check = () => {
    if (!registration || !navigator.onLine || document.visibilityState !== 'visible') return;
    if (registration.waiting) markReady();
    if (Date.now() - lastCheck < 60_000) return;
    lastCheck = Date.now();
    void registration.update().catch(() => undefined);
  };
  registerSW({
    immediate: true,
    onNeedRefresh: markReady,
    // The UI, not Workbox, decides when this tab may reload.
    onNeedReload: markReady,
    onRegisteredSW: (_, activeRegistration) => {
      registration = activeRegistration;
      check();
    },
  });
  document.addEventListener('visibilitychange', check);
  window.addEventListener('online', check);
  window.setInterval(check, 60_000);
}

export function applyPwaUpdate() {
  if (state !== 'ready') return;
  const waiting = registration?.waiting;
  if (!waiting) {
    // Another tab may already have activated the replacement.
    window.location.reload();
    return;
  }
  requested = true;
  setState('applying');
  waiting.postMessage({ type: 'SKIP_WAITING' });
  window.setTimeout(() => {
    if (state === 'applying') {
      requested = false;
      setState('ready');
    }
  }, 10_000);
}

/** Used when a game no longer matches this version of the app. */
export async function updateAppNow() {
  await registration?.update().catch(() => undefined);
  const worker = registration?.installing;
  if (worker)
    await new Promise<void>((resolve) => {
      const settled = () => {
        if (worker.state !== 'installing') resolve();
      };
      worker.addEventListener('statechange', settled);
      window.setTimeout(resolve, 30_000);
      settled();
    });
  markReady();
  applyPwaUpdate();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePwaUpdate() {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => 'idle' as UpdateState,
  );
}
