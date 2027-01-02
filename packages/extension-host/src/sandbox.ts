import type { ExtensionManifest, Permission } from '../../extension-contracts/src/types.ts';
import { PROTOCOL_VERSION } from '../../extension-sdk/src/protocol.ts';
import { hasEffectivePermission } from './permissions.ts';

// The host owns Escape handling, even while focus is inside the opaque
// sandbox. Reuse the transferred channel rather than a global parent listener.
// Focusing an iframe can reset its active control to the body. Keep that
// control local to the sandbox and restore it only on the next focus return.
const exitBridge = `<script>(() => {
  let port;
  let exitTarget;
  window.addEventListener('focus', event => {
    if (!event.isTrusted || !exitTarget) return;
    const target = exitTarget;
    exitTarget = undefined;
    if (target.isConnected && document.activeElement === document.body) target.focus({ preventScroll: true });
  });
  window.addEventListener('message', event => {
    if (event.source === window.parent && event.data?.type === 'APRINCAR_CONNECT' &&
        event.data?.protocolVersion === ${PROTOCOL_VERSION} && event.ports?.[0]) port = event.ports[0];
  });
  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !event.isTrusted || event.repeat || event.defaultPrevented || !port) return;
    event.preventDefault();
    const active = document.activeElement;
    exitTarget = active instanceof HTMLElement && active !== document.body ? active : undefined;
    port.postMessage({ type: 'APRINCAR_REQUEST_EXIT' });
  });
  // Focus inside an opaque frame does not scroll the page around it. Only
  // keyboard focus is told, so nothing moves under a finger.
  window.addEventListener('focusin', event => {
    if (!event.isTrusted || !port || !(event.target instanceof HTMLElement) || !event.target.matches(':focus-visible')) return;
    const { top, bottom } = event.target.getBoundingClientRect();
    port.postMessage({ type: 'APRINCAR_FOCUS', top, bottom });
  });
})();</script>`;

export function buildSandboxDocument(
  html: string,
  manifest: Pick<ExtensionManifest, 'permissions' | 'optionalPermissions'>,
  grantedPermissions: readonly Permission[] = [],
  enableExitBridge = false,
): string {
  const connect = hasEffectivePermission(manifest as ExtensionManifest, grantedPermissions, 'network')
    ? 'https:'
    : "'none'";
  const csp = `default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src ${connect}; worker-src blob:; child-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'`;
  const meta = `<meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="referrer" content="no-referrer">${enableExitBridge ? exitBridge : ''}`;

  // The policy must be the first thing parsed. Looking for <head> inside the
  // game's own markup can be fooled by a comment or a string. The parser merges
  // the document that follows into this one.
  return `<!doctype html><html><head>${meta}</head>${html}`;
}

export function buildIframePermissionsPolicy(
  manifest: Pick<ExtensionManifest, 'permissions' | 'optionalPermissions'>,
  grantedPermissions: readonly Permission[] = [],
): string {
  const feature = (permission: Extract<Permission, 'camera' | 'microphone' | 'geolocation'>) =>
    hasEffectivePermission(manifest as ExtensionManifest, grantedPermissions, permission)
      ? `${permission} *`
      : `${permission} 'none'`;

  return [feature('camera'), feature('microphone'), feature('geolocation')].join('; ');
}
