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
})();</script>`;

function findOpeningTagEnd(html: string, tagName: 'head' | 'html'): number {
  const lower = html.toLowerCase();
  const needle = `<${tagName}`;
  let from = 0;

  while (from < lower.length) {
    const start = lower.indexOf(needle, from);
    if (start === -1) return -1;

    const boundary = lower[start + needle.length];
    if (boundary !== undefined && !/\s|>|\//.test(boundary)) {
      from = start + needle.length;
      continue;
    }

    let quote: '"' | "'" | null = null;
    for (let index = start + needle.length; index < html.length; index += 1) {
      const char = html[index];
      if (quote) {
        if (char === quote) quote = null;
        continue;
      }
      if (char === '"' || char === "'") {
        quote = char;
        continue;
      }
      if (char === '>') return index + 1;
    }

    return -1;
  }

  return -1;
}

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

  const headEnd = findOpeningTagEnd(html, 'head');
  if (headEnd !== -1) return `${html.slice(0, headEnd)}${meta}${html.slice(headEnd)}`;

  const htmlEnd = findOpeningTagEnd(html, 'html');
  if (htmlEnd !== -1) return `${html.slice(0, htmlEnd)}<head>${meta}</head>${html.slice(htmlEnd)}`;

  return `<!doctype html><html><head>${meta}</head><body>${html}</body></html>`;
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
