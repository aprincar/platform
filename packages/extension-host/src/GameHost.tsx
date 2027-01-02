import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  PROTOCOL_VERSION,
  isGameMessage,
  validateGameMessagePayload,
  type HostResponse,
} from '../../extension-sdk/src/protocol.ts';
import type { ExtensionManifest, Permission } from '../../extension-contracts/src/types.ts';
import { buildIframePermissionsPolicy, buildSandboxDocument } from './sandbox.ts';
import { createMessageQueue } from './message-queue.ts';

export interface GameHostServices {
  handle(
    message: { type: string; requestId?: string; payload?: unknown },
    manifest: ExtensionManifest,
  ): Promise<unknown>;
  finish?(): Promise<void>;
}

const EMPTY_PERMISSIONS: readonly Permission[] = [];

// Scrolls what surrounds the frame until this part of it can be seen.
function revealInFrame(frame: HTMLElement, top: unknown, bottom: unknown) {
  if (!Number.isFinite(top) || !Number.isFinite(bottom)) return;
  const margin = 8;
  for (let box = frame.parentElement; box; box = box.parentElement) {
    if (box.scrollHeight <= box.clientHeight || !/auto|scroll/.test(getComputedStyle(box).overflowY))
      continue;
    const view = box.getBoundingClientRect();
    const origin = frame.getBoundingClientRect().top;
    const below = origin + Number(bottom) + margin - view.bottom;
    const above = view.top - (origin + Number(top) - margin);
    if (above > 0) box.scrollTop -= above;
    else if (below > 0) box.scrollTop += Math.min(below, -above);
  }
}

export function GameHost({
  html,
  manifest,
  services,
  title,
  muted = false,
  wrapUp = 0,
  onRequestExit,
  grantedPermissions = EMPTY_PERMISSIONS,
}: {
  html: string;
  manifest: ExtensionManifest;
  services: GameHostServices;
  title?: string;
  muted?: boolean;
  /** Each new number asks the game to keep unsaved work before the host closes it. */
  wrapUp?: number;
  onRequestExit?: () => void;
  grantedPermissions?: readonly Permission[];
}) {
  const [mountFrame, setMountFrame] = useState(false);
  const ref = useRef<HTMLIFrameElement>(null);
  const portRef = useRef<MessagePort | null>(null);
  const mutedRef = useRef(muted);
  const onRequestExitRef = useRef(onRequestExit);

  useLayoutEffect(() => {
    onRequestExitRef.current = onRequestExit;
  }, [onRequestExit]);

  useEffect(() => {
    mutedRef.current = muted;
    portRef.current?.postMessage({ type: 'host.audio', muted });
  }, [muted]);

  useEffect(() => {
    if (wrapUp) ref.current?.contentWindow?.postMessage({ type: 'APRINCAR_WRAP_UP' }, '*');
  }, [wrapUp]);

  // StrictMode replays the initial effect cleanup. WebKit can already
  // have delivered srcdoc's only load event by then, leaving a closed port.
  // Insert the frame on the first update, before painting the game.
  useLayoutEffect(() => {
    setMountFrame(true);
  }, []);

  // A srcdoc iframe can finish loading before passive effects run,
  // leaving the game without its host channel. Listen during commit.
  useLayoutEffect(() => {
    const frame = ref.current;
    if (!frame) return;
    let disposeConnection: (() => void) | undefined;
    let connectedOnce = false;

    const onLoad = () => {
      disposeConnection?.();
      // A new document must not inherit the previous game session.
      if (connectedOnce) return;
      connectedOnce = true;
      const channel = new MessageChannel();
      let active = true;
      const queue = createMessageQueue(32);
      portRef.current = channel.port1;
      channel.port1.onmessage = (event) => {
        const message = event.data;
        // Exit request is a UI-only notification on this frame's channel.
        // Never route it to persistence or navigate without host confirmation.
        if (message?.type === 'APRINCAR_REQUEST_EXIT') {
          if (active && document.activeElement === frame) onRequestExitRef.current?.();
          return;
        }
        if (message?.type === 'APRINCAR_FOCUS') {
          if (active && document.activeElement === frame) revealInFrame(frame, message.top, message.bottom);
          return;
        }
        if (!isGameMessage(message)) return;
        const validation = validateGameMessagePayload(message, manifest);
        if (!validation.ok) {
          if (
            typeof message.requestId === 'string' &&
            message.requestId.length > 0 &&
            message.requestId.length <= 128
          ) {
            channel.port1.postMessage({
              type: 'host.response',
              requestId: message.requestId,
              ok: false,
              error: 'Invalid game message',
            } satisfies HostResponse);
          }
          return;
        }
        const admitted = queue.enqueue(async () => {
          if (!active) return;
          try {
            const payload = await services.handle(message, manifest);
            if (active && message.requestId) {
              channel.port1.postMessage({
                type: 'host.response',
                requestId: message.requestId,
                ok: true,
                payload,
              } satisfies HostResponse);
            }
          } catch (error) {
            if (active && message.requestId) {
              channel.port1.postMessage({
                type: 'host.response',
                requestId: message.requestId,
                ok: false,
                error: error instanceof Error ? error.message : 'Host error',
              } satisfies HostResponse);
            }
          }
        });
        if (!admitted && message.requestId) {
          channel.port1.postMessage({
            type: 'host.response',
            requestId: message.requestId,
            ok: false,
            error: 'Game request queue is full',
          } satisfies HostResponse);
        }
      };
      channel.port1.start();
      frame.contentWindow?.postMessage(
        { type: 'APRINCAR_CONNECT', protocolVersion: PROTOCOL_VERSION, muted: mutedRef.current },
        '*',
        [channel.port2],
      );

      // A release in the host is invisible to sandboxed drawing games. Only
      // relay the cancellation of a mouse drag that left this exact frame.
      const relayMouseCancel =
        manifest.publisher === 'aprincar' &&
        ((manifest.id === 'aprincar.write-a' && manifest.permissions.includes('handwriting')) ||
          (manifest.id === 'aprincar.paint-free' && manifest.permissions.includes('storage')));
      let outsideMouse: number | undefined;
      const leave = (event: PointerEvent) => {
        if (event.isTrusted && event.pointerType === 'mouse' && (event.buttons & 1) === 1)
          outsideMouse = event.pointerId;
      };
      const enter = (event: PointerEvent) => {
        if (event.pointerId === outsideMouse) outsideMouse = undefined;
      };
      const release = (event: PointerEvent) => {
        if (
          !active ||
          !event.isTrusted ||
          event.pointerType !== 'mouse' ||
          event.pointerId !== outsideMouse ||
          (event.type === 'pointerup' && event.button !== 0)
        )
          return;
        outsideMouse = undefined;
        channel.port1.postMessage({ type: 'host.mouseCancel' });
      };
      if (relayMouseCancel) {
        frame.addEventListener('pointerout', leave);
        frame.addEventListener('pointerover', enter);
        window.addEventListener('pointerup', release, true);
        window.addEventListener('pointercancel', release, true);
      }
      disposeConnection = () => {
        active = false;
        if (relayMouseCancel) {
          frame.removeEventListener('pointerout', leave);
          frame.removeEventListener('pointerover', enter);
          window.removeEventListener('pointerup', release, true);
          window.removeEventListener('pointercancel', release, true);
        }
        channel.port1.onmessage = null;
        channel.port1.close();
        if (portRef.current === channel.port1) portRef.current = null;
        void queue
          .drain()
          .then(() => services.finish?.())
          .catch(() => undefined);
      };
    };
    frame.addEventListener('load', onLoad);
    return () => {
      frame.removeEventListener('load', onLoad);
      disposeConnection?.();
    };
  }, [mountFrame, html, manifest, services, grantedPermissions]);

  if (!mountFrame) return null;

  return (
    <iframe
      ref={ref}
      title={title ?? manifest.name['pt-BR'] ?? manifest.id}
      srcDoc={buildSandboxDocument(html, manifest, grantedPermissions, Boolean(onRequestExit))}
      sandbox="allow-scripts"
      allow={buildIframePermissionsPolicy(manifest, grantedPermissions)}
      referrerPolicy="no-referrer"
      style={{ width: '100%', height: '100%', border: 0, background: '#fff' }}
    />
  );
}
