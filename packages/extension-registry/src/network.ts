import type { RegistryEntry } from '../../extension-contracts/src/types.ts';

// Limits apply to decoded response bytes. Content-Length can describe a
// compressed response or be absent, so also enforce them while streaming.
const limits = { catalog: 512 * 1024, manifest: 128 * 1024, game: 8 * 1024 * 1024 };
type Resource = keyof typeof limits;
const digest = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

function localPath(url: string, file: string) {
  const parts = url.split('/');
  return (
    parts.shift() === '' &&
    parts.pop() === file &&
    parts.every((part) => /^[a-zA-Z0-9_.-]+$/.test(part) && part !== '.' && part !== '..')
  );
}

async function readResource(url: string, kind: Resource, signal?: AbortSignal, external = false) {
  const response = await fetch(url, {
    signal,
    redirect: 'error',
    // These addresses have no version. An old copy would fail the new integrity.
    cache: 'no-cache',
    mode: external ? 'cors' : 'same-origin',
    credentials: external ? 'omit' : 'same-origin',
    referrerPolicy: 'no-referrer',
  });
  const limit = limits[kind];
  const expected = kind === 'game' ? 'text/html' : 'application/json';
  const type = response.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase();
  const length = response.headers.get('content-length');
  if (
    response.status !== 200 ||
    response.redirected ||
    type !== expected ||
    !response.body ||
    (length !== null && (!/^\d+$/.test(length) || Number(length) > limit))
  ) {
    void response.body?.cancel().catch(() => undefined);
    throw new Error('Invalid ' + kind + ' response');
  }
  const reader = response.body.getReader();
  // Some transports do not propagate abort to an already returned stream.
  const cancel = () => {
    void reader.cancel().catch(() => undefined);
  };
  if (signal?.aborted) cancel();
  else signal?.addEventListener('abort', cancel, { once: true });
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        signal?.throwIfAborted();
        return text + decoder.decode();
      }
      bytes += value.byteLength;
      if (bytes > limit) throw new Error('Response too large for ' + kind);
      text += decoder.decode(value, { stream: true });
    }
  } catch (error) {
    void reader.cancel().catch(() => undefined);
    throw error;
  } finally {
    signal?.removeEventListener('abort', cancel);
    reader.releaseLock();
  }
}

// Bundle integrity and cache ownership remain with ExtensionManager. Its
// existing timeout covers both the request and this bounded stream read.
export const officialNetwork = {
  async fetch(url: string, options?: { signal?: AbortSignal }) {
    const kind = localPath(url, 'game.html') ? 'game' : localPath(url, 'manifest.json') ? 'manifest' : null;
    if (!kind) throw new Error('Invalid official package route');
    const body = await readResource(url, kind, options?.signal);
    return { ok: true, text: async () => body, json: async () => JSON.parse(body) };
  },
};

function isBundledCatalog(value: unknown, source: 'download' | 'saved'): value is RegistryEntry[] {
  if (!Array.isArray(value) || !value.length) return false;
  const ids = new Set<string>();
  return value.every((entry) => {
    if (
      !entry ||
      typeof entry.id !== 'string' ||
      ids.has(entry.id) ||
      entry.trust !== 'official' ||
      typeof entry.publisher !== 'string' ||
      typeof entry.version !== 'string' ||
      typeof entry.name?.['pt-BR'] !== 'string' ||
      !Array.isArray(entry.skills) ||
      !entry.skills.every((skill: unknown) => typeof skill === 'string') ||
      !digest(entry.integrity) ||
      ((source === 'download' || entry.manifestIntegrity !== undefined) &&
        !digest(entry.manifestIntegrity)) ||
      typeof entry.entryUrl !== 'string' ||
      typeof entry.manifestUrl !== 'string' ||
      !localPath(entry.entryUrl, 'game.html') ||
      !/^\/(?!\/)[a-zA-Z0-9/_-]+\/game\.html$/.test(entry.entryUrl) ||
      entry.manifestUrl !== entry.entryUrl.replace(/game\.html$/, 'manifest.json')
    )
      return false;
    ids.add(entry.id);
    return true;
  });
}

async function requestCatalog(url: string, signal: AbortSignal, external = false): Promise<unknown> {
  signal.throwIfAborted();
  if (!external && !localPath(url, 'registry.json')) throw new Error('Invalid registry route');
  const controller = new AbortController();
  let abort = () => {};
  const cancelled = new Promise<never>((_resolve, reject) => {
    abort = () => {
      controller.abort();
      reject(new Error('Catalog request aborted'));
    };
  });
  if (signal.aborted) abort();
  else signal.addEventListener('abort', abort, { once: true });
  const timer = globalThis.setTimeout(abort, 6000);
  try {
    const body = await Promise.race([readResource(url, 'catalog', controller.signal, external), cancelled]);
    signal.throwIfAborted();
    return JSON.parse(body);
  } finally {
    globalThis.clearTimeout(timer);
    signal.removeEventListener('abort', abort);
  }
}

interface CatalogStorage {
  get(): Promise<unknown>;
  put(entries: RegistryEntry[]): Promise<void>;
}

export async function loadOfficialCatalog(localUrl: string, signal: AbortSignal, saved?: CatalogStorage) {
  try {
    const entries = await requestCatalog(localUrl, signal);
    if (!isBundledCatalog(entries, 'download')) throw new Error('Invalid bundled registry');
    // An unsuccessful local write must not discard a valid online catalog.
    if (!signal.aborted && saved) await saved.put(entries).catch(() => undefined);
    return entries;
  } catch {
    // Only a previously saved catalog may omit a digest. The manager still
    // requires the digest for any new download, even for such legacy entries.
    const previous = await saved?.get();
    return isBundledCatalog(previous, 'saved') ? previous : [];
  }
}

// Only the public Hub can opt into additional listings. The child application
// never receives this list. An external display label cannot assign trust.
export async function loadPublicListing(source: string, signal: AbortSignal): Promise<RegistryEntry[]> {
  try {
    const url = new URL(source);
    if (url.protocol !== 'https:' || url.username || url.password) return [];
    const rows = await requestCatalog(url.href, signal, true);
    if (!Array.isArray(rows)) return [];
    return rows.filter(
      (row) =>
        row &&
        typeof row.id === 'string' &&
        typeof row.version === 'string' &&
        typeof row.name?.['pt-BR'] === 'string' &&
        (row.tags === undefined ||
          (Array.isArray(row.tags) && row.tags.every((tag: unknown) => typeof tag === 'string'))) &&
        (row.ageGuidance === undefined ||
          (Number.isInteger(row.ageGuidance?.min) && Number.isInteger(row.ageGuidance?.max))),
    );
  } catch {
    return [];
  }
}
