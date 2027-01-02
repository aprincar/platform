import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useMantineColorScheme } from '@mantine/core';
import { db, extensionCacheAdapter, liveQuery, persistStorage, type ChildProfile } from '@aprincar/storage';
import { ExtensionManager } from '@aprincar/extension-manager';
import type { RegistryEntry } from '@aprincar/extension-contracts';
import { normalizeThemePreference, observeThemePreference, type AprincarThemePreference } from './theme';
import {
  mergeChildCatalog,
  visibleForChild,
  officialNetwork,
  loadOfficialCatalog,
} from '@aprincar/extension-registry';
import {
  hasDownloadIntent,
  isDownloadRemoved,
  refreshRequestedDownload,
  requestOfflineDownload,
} from './offline-download';

export interface CreateProfileInput {
  name: string;
  age?: number;
  avatar?: string;
  interests?: string[];
  focusSkills?: string[];
  dailyGoalMinutes?: number;
}

export interface AppStore {
  profile: ChildProfile | null;
  profiles: ChildProfile[];
  registry: RegistryEntry[];
  loading: boolean;
  initialized: boolean;
  createProfile(input: CreateProfileInput | string, age?: number): Promise<void>;
  selectProfile(id: string): Promise<void>;
  prepareOffline(entry: RegistryEntry): Promise<void>;
  isOfflineReady(entry: RegistryEntry): Promise<boolean>;
  addLibrary(entry: RegistryEntry): Promise<void>;
  removeLibrary(entry: RegistryEntry): Promise<void>;
  libraryIds: Set<string>;
  allowCommunity: boolean;
  setAllowCommunity(value: boolean): Promise<void>;
  themePreference: AprincarThemePreference;
  setThemePreference(value: AprincarThemePreference): Promise<void>;
  refresh(): Promise<void>;
}

const C = createContext<AppStore | null>(null);
const manager = new ExtensionManager(extensionCacheAdapter, officialNetwork);

const CATALOG_KEY = 'bundledRegistryV1:' + import.meta.env.BASE_URL;

async function loadRegistry(signal: AbortSignal) {
  const localUrl = `${import.meta.env.BASE_URL}registry.json`;
  const bundled = await loadOfficialCatalog(localUrl, signal, {
    get: async () => (await db.settings.get(CATALOG_KEY))?.value,
    put: async (value) => {
      await db.settings.put({ key: CATALOG_KEY, value });
    },
  });
  // External catalogs remain disabled until a separate curation gate exists.
  return mergeChildCatalog(bundled, []);
}

// Updating official game artwork or rules changes bundle integrity. Refresh
// only games explicitly requested on this device, one at a time, while online.
// Never automatically contact community providers or claim stale bytes work.
// Legacy cache entries without explicit intent remain usable at their exact version.
const refreshAttempts = new Map<string, Promise<boolean>>();
let refreshQueue: Promise<unknown> = Promise.resolve();
if (typeof window !== 'undefined') window.addEventListener('online', () => refreshAttempts.clear());

export const isOfflineReady = async (entry: RegistryEntry) => {
  if (await isDownloadRemoved(entry)) return false;
  if (await manager.cached(entry)) return true;
  if (entry.trust !== 'official' || !navigator.onLine) return false;
  const key = manager.key(entry);
  if (!(await hasDownloadIntent(entry))) return false;
  const identity = key + ':' + entry.integrity + ':' + (entry.manifestIntegrity ?? 'legacy');
  const pending = refreshAttempts.get(identity);
  if (pending) return (await pending) && Boolean(await manager.cached(entry));
  const update = refreshQueue
    .catch(() => undefined)
    .then(async () => {
      if (!navigator.onLine) return false;
      try {
        return await refreshRequestedDownload(entry);
      } catch {
        // The old bytes remain in storage on failure; do not report them as
        // current or ready. The explicit download action remains retryable.
        return false;
      }
    });
  refreshAttempts.set(identity, update);
  refreshQueue = update;
  try {
    return await update;
  } finally {
    // Only deduplicate in-flight work; a transient failure must remain retryable.
    if (refreshAttempts.get(identity) === update) refreshAttempts.delete(identity);
  }
};
/** What can be played right now, without waiting for a download to refresh. */
export const isCachedNow = async (entry: RegistryEntry) =>
  !(await isDownloadRemoved(entry)) && Boolean(await manager.cached(entry));
const prepareOffline = async (entry: RegistryEntry) => {
  await requestOfflineDownload(entry);
};

// Called inside the same write transaction as profile creation or selection.
// Another tab can be suspended or reloaded before its effect cleanup commits.
// Keep the last charged duration instead of billing the time it was inactive.
async function activateProfile(nextId: string) {
  const previous =
    (await db.settings.get('selectedProfile'))?.value ?? (await db.profiles.toCollection().first())?.id;
  if (typeof previous === 'string' && previous !== nextId) {
    await db.sessions
      .where('profileId')
      .equals(previous)
      .filter((row) => !row.endedAt && (row.source === 'host' || row.source === 'sdk'))
      .modify({ endedAt: new Date().toISOString() });
  }
  await db.settings.put({ key: 'selectedProfile', value: nextId });
}

async function readProfileState() {
  return db.transaction('r', [db.profiles, db.settings, db.library], async () => {
    const profiles = await db.profiles.toArray();
    const selected = String((await db.settings.get('selectedProfile'))?.value ?? '');
    const profile = profiles.find((item) => item.id === selected) ?? profiles[0] ?? null;
    const library = profile ? await db.library.where('profileId').equals(profile.id).toArray() : [];
    return { profiles, profile, libraryIds: new Set(library.map((item) => item.extensionId)) };
  });
}

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [profiles, setProfiles] = useState<ChildProfile[]>([]);
  const [profile, setProfile] = useState<ChildProfile | null>(null);
  const [catalog, setCatalog] = useState<RegistryEntry[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const refreshSequence = useRef(0);
  const [libraryIds, setLibraryIds] = useState(new Set<string>());
  const [allowCommunity, setAllowCommunityState] = useState(false);
  const [themePreference, setThemePreferenceState] = useState<AprincarThemePreference>('system');
  const [localLoading, setLoading] = useState(true);
  const loading = localLoading || catalogLoading;
  const registry = useMemo(() => visibleForChild(catalog, allowCommunity), [catalog, allowCommunity]);

  const refresh = async (snapshot?: Awaited<ReturnType<typeof readProfileState>>) => {
    const sequence = ++refreshSequence.current;
    const storedTheme = (await db.settings.get('theme'))?.value;
    const visualThemeSeed = (await db.settings.get('approvedVisualThemeV1'))?.value;
    let savedTheme = normalizeThemePreference(storedTheme);

    // The approved board defines Claro as the default product presentation.
    // Existing preview profiles inherited "system" from the older direction,
    // which makes the approved light UI open dark on phones using dark mode.
    // Migrate once, then respect any theme choice the user makes afterwards.
    if (!visualThemeSeed) {
      savedTheme = 'light';
      await db.settings.put({ key: 'theme', value: 'light' });
      await db.settings.put({ key: 'approvedVisualThemeV1', value: true });
    }

    if (storedTheme !== savedTheme && visualThemeSeed) {
      await db.settings.put({ key: 'theme', value: savedTheme });
    }
    const { profiles, profile, libraryIds } = snapshot ?? (await readProfileState());
    const allow = Boolean((await db.settings.get('allowCommunity'))?.value ?? false);
    if (sequence !== refreshSequence.current) return;
    setThemePreferenceState(savedTheme);
    setProfiles(profiles);
    setProfile(profile);
    setLibraryIds(libraryIds);
    setAllowCommunityState(allow);
    setLoading(false);
  };

  useEffect(() => {
    persistStorage().catch(() => false);
    const failClosed = () => {
      refreshSequence.current++;
      setProfiles([]);
      setProfile(null);
      setLibraryIds(new Set());
      setLoading(false);
    };
    // Observe the whole list and selection, even while waiting for first setup
    // or after erasing the final profile. Read the library in the same snapshot.
    const subscription = liveQuery(readProfileState).subscribe({
      next(snapshot) {
        const pending = refresh(snapshot);
        const sequence = refreshSequence.current;
        void pending.catch(() => {
          if (sequence === refreshSequence.current) failClosed();
        });
      },
      error: failClosed,
    });
    return () => {
      subscription.unsubscribe();
      refreshSequence.current++;
    };
  }, []);

  useEffect(() => {
    if (localLoading) return;
    let controller: AbortController | undefined;
    let active = true;
    const reload = () => {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      void loadRegistry(request.signal)
        .then((entries) => {
          if (active && !request.signal.aborted) setCatalog(entries);
        })
        .catch(() => undefined)
        .finally(() => {
          if (active && !request.signal.aborted) setCatalogLoading(false);
        });
    };
    reload();
    window.addEventListener('online', reload);
    return () => {
      active = false;
      controller?.abort();
      window.removeEventListener('online', reload);
    };
  }, [localLoading]);

  // Library components follow the same theme, or they keep light surfaces
  // behind the light text of the dark themes.
  const { setColorScheme } = useMantineColorScheme();
  useEffect(
    () =>
      observeThemePreference(themePreference, (resolved) =>
        setColorScheme(resolved === 'light' ? 'light' : 'dark'),
      ),
    [themePreference, setColorScheme],
  );

  const value = useMemo<AppStore>(
    () => ({
      profile,
      profiles,
      registry,
      loading,
      initialized: !loading,
      libraryIds,
      allowCommunity,
      themePreference,
      async setThemePreference(value) {
        const normalized = normalizeThemePreference(value);
        await db.settings.put({ key: 'theme', value: normalized });
        setThemePreferenceState(normalized);
      },
      async setAllowCommunity(value) {
        await db.settings.put({ key: 'allowCommunity', value });
        await refresh();
      },
      refresh,
      async createProfile(input, legacyAge) {
        const normalized: CreateProfileInput =
          typeof input === 'string' ? { name: input, age: legacyAge } : input;
        const dailyGoalMinutes = normalized.dailyGoalMinutes ?? 30;
        const p: ChildProfile = {
          id: crypto.randomUUID(),
          name: normalized.name.trim(),
          age: normalized.age,
          avatar: normalized.avatar ?? '⭐',
          interests: normalized.interests ?? [],
          focusSkills: normalized.focusSkills ?? [],
          dailyGoalMinutes,
          createdAt: new Date().toISOString(),
        };
        if (!p.name) throw new Error('Profile name required');
        await db.transaction('rw', [db.profiles, db.settings, db.sessions], async () => {
          await activateProfile(p.id);
          await db.profiles.add(p);
          if (typeof dailyGoalMinutes === 'number' && dailyGoalMinutes > 0) {
            await db.settings.put({ key: `dailyLimit:${p.id}`, value: dailyGoalMinutes });
          }
        });
        await refresh();
      },
      async selectProfile(id) {
        await db.transaction('rw', [db.profiles, db.settings, db.sessions], async () => {
          // A different tab may have erased the target during PIN confirmation.
          if (!(await db.profiles.get(id))) return;
          await activateProfile(id);
        });
        await refresh();
      },
      prepareOffline,
      isOfflineReady,
      async addLibrary(entry) {
        if (!profile) return;
        await db.transaction('rw', [db.profiles, db.library], async () => {
          if (!(await db.profiles.get(profile.id))) throw new Error('Profile no longer exists');
          await db.library.put({
            id: `${profile.id}:${entry.id}`,
            profileId: profile.id,
            extensionId: entry.id,
            version: entry.version,
            favorite: true,
            addedAt: new Date().toISOString(),
          });
        });
        await refresh();
      },
      async removeLibrary(entry) {
        if (!profile) return;
        await db.library.delete(`${profile.id}:${entry.id}`);
        await refresh();
      },
    }),
    [profile, profiles, registry, loading, libraryIds, allowCommunity, themePreference],
  );

  return <C.Provider value={value}>{children}</C.Provider>;
}

export function useAppStore() {
  const v = useContext(C);
  if (!v) throw new Error('AppStoreProvider missing');
  return v;
}
export { manager as extensionManager };
