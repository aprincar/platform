import type {
  ExtensionManifest,
  RegistryEntry,
  ResolvedExtension,
} from '../../extension-contracts/src/types.ts';
import { validateExtensionManifest } from '../../extension-contracts/src/validate.ts';

export interface ExtensionCache {
  get(key: string): Promise<ResolvedExtension | null>;
  put(key: string, value: ResolvedExtension, entry: RegistryEntry): Promise<void>;
  remove(key: string): Promise<void>;
}
export interface FetchLikeResponse {
  ok: boolean;
  text(): Promise<string>;
  json(): Promise<any>;
}
export interface ExtensionNetwork {
  fetch(url: string, options?: { signal?: AbortSignal }): Promise<FetchLikeResponse>;
}

export interface ExtensionManagerOptions {
  networkTimeoutMs?: number;
}

export class OfflineStorageQuotaError extends Error {
  constructor(cause: unknown) {
    super('Espaço insuficiente neste dispositivo. Libere downloads pelo gerenciador offline.', { cause });
    this.name = 'OfflineStorageQuotaError';
  }
}

export class ExtensionManager {
  private readonly cache: ExtensionCache;
  private readonly network: ExtensionNetwork;
  private readonly networkTimeoutMs: number;
  private readonly pending = new Map<string, Promise<ResolvedExtension>>();
  private readonly operations = new Map<string, Promise<unknown>>();
  constructor(cache: ExtensionCache, network: ExtensionNetwork, options: ExtensionManagerOptions = {}) {
    this.cache = cache;
    this.network = network;
    const timeout = options.networkTimeoutMs ?? 30_000;
    if (!Number.isInteger(timeout) || timeout < 1 || timeout > 120_000)
      throw new Error('Invalid extension network timeout');
    this.networkTimeoutMs = timeout;
  }
  key(entry: Pick<RegistryEntry, 'id' | 'version'>): string {
    return `${entry.id}@${entry.version}`;
  }
  async cached(entry: RegistryEntry): Promise<ResolvedExtension | null> {
    const cached = await this.cache.get(this.key(entry));
    if (!cached) return null;
    const validation = validateExtensionManifest(cached.manifest);
    if (!validation.ok || !validation.manifest || !matchesRegistry(validation.manifest, entry)) return null;
    if (typeof cached.html !== 'string' || hasRemoteCode(cached.html)) return null;
    if (
      entry.manifestIntegrity !== undefined &&
      (!/^[a-f0-9]{64}$/.test(entry.manifestIntegrity) ||
        (await sha256(JSON.stringify(cached.manifest))) !== entry.manifestIntegrity)
    )
      return null;
    if (!/^[a-f0-9]{64}$/.test(entry.integrity) || (await sha256(cached.html)) !== entry.integrity)
      return null;
    return { ...cached, source: 'cache' };
  }
  // A catalog/bundle update can change integrity without changing the
  // extension version. Use existing cache presence only as download intent,
  // never as authority to execute stale or unverified code.
  async refreshPreviouslyCached(entry: RegistryEntry): Promise<ResolvedExtension | null> {
    if (entry.trust !== 'official' || !(await this.cache.get(this.key(entry)))) return null;
    return this.resolve(entry);
  }

  // Serialize mutations of the same cache key, including eviction. Different
  // games can download independently. Coalesce only the same exact registration.
  private enqueue<T>(key: string, operation: () => Promise<T>): Promise<T> {
    const previous = this.operations.get(key) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(operation);
    this.operations.set(key, next);
    void next
      .finally(() => {
        if (this.operations.get(key) === next) this.operations.delete(key);
      })
      .catch(() => undefined);
    return next;
  }

  resolve(entry: RegistryEntry): Promise<ResolvedExtension> {
    const key = this.key(entry);
    const identity = JSON.stringify([
      key,
      // Official downloads have stricter metadata requirements than community downloads.
      entry.trust,
      entry.integrity,
      entry.manifestIntegrity,
      entry.publisher,
      entry.skills,
      entry.secondarySkills ?? [],
      entry.manifestUrl,
      entry.entryUrl,
    ]);
    const existing = this.pending.get(identity);
    if (existing) return existing;
    const operation = this.enqueue(key, () => this.resolveOnce(entry));
    this.pending.set(identity, operation);
    void operation
      .finally(() => {
        if (this.pending.get(identity) === operation) this.pending.delete(identity);
      })
      .catch(() => undefined);
    return operation;
  }

  private async resolveOnce(entry: RegistryEntry): Promise<ResolvedExtension> {
    const key = this.key(entry);
    if (!/^[a-f0-9]{64}$/.test(entry.integrity)) throw new Error('Missing or invalid extension integrity');
    const cached = await this.cached(entry);
    if (cached) return cached;
    // Keep previously prepared legacy packages usable offline, but never
    // download new official metadata without a catalog digest.
    if (entry.trust === 'official' && !/^[a-f0-9]{64}$/.test(entry.manifestIntegrity ?? ''))
      throw new Error('Missing or invalid manifest integrity for an official download');
    // The deadline only covers network reads. A timeout must never race an
    // IndexedDB write: an in-progress cache mutation retains the queue until
    // it actually completes. Late network responses cannot reach cache.put.
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let manifestRaw: any;
    let html: string;
    try {
      const networkRead = (async () => {
        const [manifestResponse, htmlResponse] = await Promise.all([
          this.network.fetch(entry.manifestUrl, { signal: controller.signal }),
          this.network.fetch(entry.entryUrl, { signal: controller.signal }),
        ]);
        if (!manifestResponse.ok || !htmlResponse.ok) throw new Error(`Unable to fetch extension ${key}`);
        const [raw, content] = await Promise.all([manifestResponse.json(), htmlResponse.text()]);
        return { raw, content };
      })();
      const deadline = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error(`Extension download timed out: ${key}`));
        }, this.networkTimeoutMs);
      });
      const result = await Promise.race([networkRead, deadline]);
      manifestRaw = result.raw;
      html = result.content;
    } finally {
      if (timer !== undefined) clearTimeout(timer);
      controller.abort();
    }
    if (
      entry.manifestIntegrity !== undefined &&
      (!/^[a-f0-9]{64}$/.test(entry.manifestIntegrity) ||
        (await sha256(JSON.stringify(manifestRaw))) !== entry.manifestIntegrity)
    )
      throw new Error('Manifest integrity mismatch');
    const validation = validateExtensionManifest(manifestRaw);
    if (!validation.ok || !validation.manifest)
      throw new Error(`Invalid extension manifest: ${validation.errors.join('; ')}`);
    if (!matchesRegistry(validation.manifest, entry))
      throw new Error('Registry entry does not match extension manifest identity or skills');
    if (hasRemoteCode(html)) throw new Error('Remote executable code is forbidden');
    if (entry.integrity) {
      const actual = await sha256(html);
      if (actual !== entry.integrity) throw new Error('Extension integrity mismatch');
    }
    const resolved: ResolvedExtension = {
      manifest: validation.manifest,
      html,
      source: 'remote',
      resolvedAt: new Date().toISOString(),
    };
    try {
      await this.cache.put(key, resolved, entry);
    } catch (error) {
      if (error instanceof Error && error.name === 'QuotaExceededError') {
        throw new OfflineStorageQuotaError(error);
      }
      throw error;
    }
    return resolved;
  }
  async unpin(entry: Pick<RegistryEntry, 'id' | 'version'>): Promise<void> {
    const key = this.key(entry);
    // A new resolve after unpin must be queued behind the removal, not
    // attached to the older in-flight request.
    for (const identity of this.pending.keys()) {
      if (JSON.parse(identity)[0] === key) this.pending.delete(identity);
    }
    await this.enqueue(key, () => this.cache.remove(key));
  }
}

export async function sha256(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function matchesRegistry(manifest: ExtensionManifest, entry: RegistryEntry): boolean {
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id));
  return (
    manifest.kind === 'game' &&
    manifest.id === entry.id &&
    manifest.version === entry.version &&
    manifest.publisher === entry.publisher &&
    Array.isArray(entry.skills) &&
    same(manifest.contributes.skills, entry.skills) &&
    same(manifest.contributes.secondarySkills ?? [], entry.secondarySkills ?? [])
  );
}

function hasRemoteCode(html: string): boolean {
  return (
    /<script[^>]+src\s*=\s*["']?\s*(?:https?:)?\/\//i.test(html) ||
    /import\s*\([^)]*(?:https?:)?\/\//i.test(html)
  );
}
