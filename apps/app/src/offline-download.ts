import { db, extensionCacheAdapter } from '@aprincar/storage';
import { ExtensionManager } from '@aprincar/extension-manager';
import type { RegistryEntry, ResolvedExtension } from '@aprincar/extension-contracts';

const intentKey = (id: string) => `offlineDownloadIntentV1:${id}`;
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
          if ((await db.settings.get(intentKey(entry.id)))?.value !== token)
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
  if ((await db.settings.get(intentKey(entry.id)))?.value !== token)
    throw new Error('Download request was removed or replaced');
  return result;
}

export async function requestOfflineDownload(entry: RegistryEntry): Promise<void> {
  const token = crypto.randomUUID();
  await db.settings.put({ key: intentKey(entry.id), value: token });
  await resolveWithIntent(entry, token);
}

export async function refreshRequestedDownload(entry: RegistryEntry): Promise<boolean> {
  if (entry.trust !== 'official') return false;
  const token = (await db.settings.get(intentKey(entry.id)))?.value;
  if (typeof token !== 'string') return false;
  await resolveWithIntent(entry, token);
  return true;
}

export async function removeOfflineDownload(entry: Pick<RegistryEntry, 'id'>): Promise<void> {
  await db.transaction('rw', [db.settings, db.extensionCache], async () => {
    await db.settings.put({ key: intentKey(entry.id), value: false });
    await db.extensionCache.where('manifest.id').equals(entry.id).delete();
  });
}
