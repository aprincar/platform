import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { db, extensionCacheAdapter, persistStorage, type ChildProfile } from '@aprincar/storage';
import { ExtensionManager } from '@aprincar/extension-manager';
import type { RegistryEntry } from '@aprincar/extension-contracts';
import { normalizeThemePreference, observeThemePreference, type AprincarThemePreference } from './theme';
import { mergeChildCatalog, visibleForChild } from '@aprincar/extension-registry';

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
const manager = new ExtensionManager(extensionCacheAdapter, { fetch: (url) => fetch(url) });

async function loadRegistry() {
  const urls = [
    `${import.meta.env.BASE_URL}registry.json`,
    ...String(import.meta.env.VITE_APRINCAR_REGISTRY_URLS ?? '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean),
  ];
  let bundled: RegistryEntry[] = [];
  const external: RegistryEntry[][] = [];
  for (const [index, url] of urls.entries()) {
    try {
      const r = await fetch(url);
      if (!r.ok) continue;
      const entries = await r.json();
      if (!Array.isArray(entries)) continue;
      if (index === 0) bundled = entries;
      else external.push(entries);
    } catch {
      // Offline startup is expected; cached extensions and local data remain usable.
    }
  }
  return mergeChildCatalog(bundled, external);
}

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [profiles, setProfiles] = useState<ChildProfile[]>([]);
  const [profile, setProfile] = useState<ChildProfile | null>(null);
  const [registry, setRegistry] = useState<RegistryEntry[]>([]);
  const [libraryIds, setLibraryIds] = useState(new Set<string>());
  const [allowCommunity, setAllowCommunityState] = useState(false);
  const [themePreference, setThemePreferenceState] = useState<AprincarThemePreference>('system');
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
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

    setThemePreferenceState(savedTheme);
    if (storedTheme !== savedTheme && visualThemeSeed) {
      await db.settings.put({ key: 'theme', value: savedTheme });
    }
    const ps = await db.profiles.toArray();
    setProfiles(ps);
    const selected = String((await db.settings.get('selectedProfile'))?.value ?? '');
    const p = ps.find((x) => x.id === selected) ?? ps[0] ?? null;
    setProfile(p);
    const lib = p ? await db.library.where('profileId').equals(p.id).toArray() : [];
    setLibraryIds(new Set(lib.map((x) => x.extensionId)));
    const allow = Boolean((await db.settings.get('allowCommunity'))?.value ?? false);
    setAllowCommunityState(allow);
    const loaded = await loadRegistry();
    setRegistry(visibleForChild(loaded, allow));
    setLoading(false);
  };

  useEffect(() => {
    persistStorage().catch(() => false);
    refresh();
  }, []);

  useEffect(() => observeThemePreference(themePreference), [themePreference]);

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
        const p: ChildProfile = {
          id: crypto.randomUUID(),
          name: normalized.name.trim(),
          age: normalized.age,
          avatar: normalized.avatar ?? '⭐',
          interests: normalized.interests ?? [],
          focusSkills: normalized.focusSkills ?? [],
          dailyGoalMinutes: normalized.dailyGoalMinutes,
          createdAt: new Date().toISOString(),
        };
        await db.profiles.add(p);
        await db.settings.put({ key: 'selectedProfile', value: p.id });
        if (typeof normalized.dailyGoalMinutes === 'number' && normalized.dailyGoalMinutes > 0) {
          await db.settings.put({ key: `dailyLimit:${p.id}`, value: normalized.dailyGoalMinutes });
        }
        await refresh();
      },
      async selectProfile(id) {
        await db.settings.put({ key: 'selectedProfile', value: id });
        await refresh();
      },
      async prepareOffline(entry) {
        await manager.resolve(entry);
      },
      async isOfflineReady(entry) {
        return !!(await manager.cached(entry));
      },
      async addLibrary(entry) {
        if (!profile) return;
        await db.library.put({
          id: `${profile.id}:${entry.id}`,
          profileId: profile.id,
          extensionId: entry.id,
          version: entry.version,
          favorite: true,
          addedAt: new Date().toISOString(),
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
