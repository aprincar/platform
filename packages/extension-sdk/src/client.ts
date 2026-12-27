import { PROTOCOL_VERSION, type GameMessage, type HostResponse } from './protocol.ts';

type Pending = {
  resolve: (value: any) => void;
  reject: (reason?: any) => void;
  timer: ReturnType<typeof setTimeout>;
};
const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;
export class AprincarGameClient {
  private readonly requestTimeoutMs: number;
  private port: MessagePort | null = null;
  private pending = new Map<string, Pending>();
  private connectedPromise: Promise<void>;
  private connectedResolve!: () => void;

  constructor(requestTimeoutMs = DEFAULT_REQUEST_TIMEOUT_MS) {
    this.requestTimeoutMs = requestTimeoutMs;
    this.connectedPromise = new Promise((resolve) => {
      this.connectedResolve = resolve;
    });
    window.addEventListener('message', (event) => {
      if (
        event.data?.type !== 'APRINCAR_CONNECT' ||
        event.data?.protocolVersion !== PROTOCOL_VERSION ||
        !event.ports?.[0]
      )
        return;
      this.port?.close();
      this.port = event.ports[0];
      this.port.onmessage = (message) => this.onResponse(message.data);
      this.port.onmessageerror = () => {
        for (const [id, pending] of this.pending) {
          clearTimeout(pending.timer);
          pending.reject(new Error('Game host connection failed'));
          this.pending.delete(id);
        }
      };
      this.port.start();
      this.connectedResolve();
      this.notify('game.ready', { protocolVersion: PROTOCOL_VERSION });
    });
  }

  async ready(): Promise<void> {
    return this.connectedPromise;
  }
  async request(type: GameMessage['type'], payload: unknown = {}, stableRequestId?: string): Promise<any> {
    await this.ready();
    const requestId = stableRequestId ?? crypto.randomUUID();
    if (!requestId || requestId.length > 128) throw new Error('Invalid request ID');
    if (this.pending.has(requestId)) throw new Error('Request ID already pending');
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(requestId);
        reject(new Error('Game host request timed out'));
      }, this.requestTimeoutMs);
      this.pending.set(requestId, { resolve, reject, timer });
      try {
        this.port!.postMessage({ type, requestId, payload } satisfies GameMessage);
      } catch (error) {
        clearTimeout(timer);
        this.pending.delete(requestId);
        reject(error);
      }
    });
  }
  async notify(type: GameMessage['type'], payload: unknown = {}): Promise<void> {
    await this.ready().catch(() => undefined);
    this.port?.postMessage({ type, payload } satisfies GameMessage);
  }
  readonly session = {
    start: (payload: unknown = {}) => this.request('session.start', payload),
    complete: (payload: unknown = {}) => this.request('session.complete', payload),
    abandon: (payload: unknown = {}) => this.request('session.abandon', payload),
  };
  readonly evidence = {
    submit: (payload: unknown, requestId?: string) => this.request('evidence.submit', payload, requestId),
  };
  readonly rewards = {
    request: (payload: unknown, requestId?: string) => this.request('reward.request', payload, requestId),
  };
  readonly storage = {
    get: (key: string, scope: 'device' | 'profile' = 'profile') =>
      this.request('storage.get', { key, scope }),
    set: (key: string, value: unknown, scope: 'device' | 'profile' = 'profile') =>
      this.request('storage.set', { key, value, scope }),
    advanceLevel: (nextLevel: number) =>
      this.request('storage.advanceLevel', { key: 'round-progress:v1', nextLevel }),
    paintCommit: (
      action: 'save' | 'delete' | 'recover',
      id: string,
      value?: unknown,
      existing?: boolean,
      expectedRevision?: string | null,
    ) =>
      this.request('storage.paintCommit', {
        action,
        id,
        ...(action === 'save'
          ? { value, existing, expectedRevision }
          : action === 'delete'
            ? { expectedRevision }
            : {}),
      }),
    remove: (key: string, scope: 'device' | 'profile' = 'profile') =>
      this.request('storage.remove', { key, scope }),
  };
  readonly capability = {
    request: (name: string, payload: unknown = {}) => this.request('capability.request', { name, payload }),
  };

  private onResponse(value: HostResponse): void {
    if (value?.type !== 'host.response' || !value.requestId) return;
    const pending = this.pending.get(value.requestId);
    if (!pending) return;
    this.pending.delete(value.requestId);
    clearTimeout(pending.timer);
    value.ok
      ? pending.resolve(value.payload)
      : pending.reject(new Error(value.error ?? 'Host request failed'));
  }
}
