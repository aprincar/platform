import { db, extensionCacheAdapter } from '@aprincar/storage';
import { ExtensionManager } from '@aprincar/extension-manager';
import type { RegistryEntry, ResolvedExtension } from '@aprincar/extension-contracts';

const intentKey = (id: string) => `offlineDownloadIntentV1:${id}`;
const revisionKey = (id: string) => `offlineDownloadRevisionV1:${id}`;
const revisionOf = (entry: RegistryEntry) =>
  JSON.stringify([entry.version, entry.integrity, entry.manifestIntegrity ?? null]);
const network = { fetch: (url: string, options?: { signal?: AbortSignal }) => fetch(url, options) };

export async function isDownloadRemoved(entry: Pick<RegistryEntry, 'id'>): Promise<boolean> {
  return (await db.settings.get(intentKey(entry.id)))?.value === false;
}

export async function hasDownloadIntent(entry: Pick<RegistryEntry, 'id'>): Promise<boolean> {
  return typeof (await db.settings.get(intentKey(entry.id)))?.value === 'string';
}

function guardedManager(entry: RegistryEntry, token: string) {
  return new ExtensionManager(
    {
      ...extensionCacheAdapter,
      async put(key: string, value: ResolvedExtension) {
        await db.transaction('rw', [db.settings, db.extensionCache], async () => {
          if (
            (await db.settings.get(intentKey(entry.id)))?.value !== token ||
            (await db.settings.get(revisionKey(entry.id)))?.value !== revisionOf(entry)
          )
            throw new Error('Download request was removed or replaced');
          await db.extensionCache.put({ ...value, key });
        });
      },
    },
    network,
  );
}

async function resolveWithIntent(entry: RegistryEntry, token: string) {
  const result = await guardedManager(entry, token).resolve(entry);
  const current = await db.transaction('r', db.settings, async () => ({
    token: (await db.settings.get(intentKey(entry.id)))?.value,
    revision: (await db.settings.get(revisionKey(entry.id)))?.value,
  }));
  if (current.token !== token || current.revision !== revisionOf(entry))
    throw new Error('Download request was removed or replaced');
  return result;
}

export async function requestOfflineDownload(entry: RegistryEntry): Promise<void> {
  const token = crypto.randomUUID();
  await db.transaction('rw', db.settings, async () => {
    await db.settings.put({ key: intentKey(entry.id), value: token });
    await db.settings.put({ key: revisionKey(entry.id), value: revisionOf(entry) });
  });
  await resolveWithIntent(entry, token);
}

export async function refreshRequestedDownload(entry: RegistryEntry): Promise<boolean> {
  if (entry.trust !== 'official') return false;
  const token = await db.transaction('rw', db.settings, async () => {
    const current = (await db.settings.get(intentKey(entry.id)))?.value;
    if (typeof current !== 'string') return null;
    await db.settings.put({ key: revisionKey(entry.id), value: revisionOf(entry) });
    return current;
  });
  if (token === null) return false;
  await resolveWithIntent(entry, token);
  return true;
}

export async function removeOfflineDownload(entry: Pick<RegistryEntry, 'id'>): Promise<void> {
  await db.transaction('rw', [db.settings, db.extensionCache], async () => {
    await db.settings.put({ key: intentKey(entry.id), value: false });
    await db.settings.delete(revisionKey(entry.id));
    await db.extensionCache.where('manifest.id').equals(entry.id).delete();
  });
}
