import { loadOfficialCatalog, loadPublicListing } from './network.ts';
import type { RegistryEntry, TrustLevel } from '@aprincar/extension-contracts';
export function mergeRegistries(...registries: RegistryEntry[][]): RegistryEntry[] {
  const map = new Map<string, RegistryEntry>();
  for (const registry of registries)
    for (const entry of registry) {
      const key = `${entry.id}@${entry.version}`;
      const current = map.get(key);
      if (!current || rank(entry.trust) > rank(current.trust)) map.set(key, entry);
    }
  return [...map.values()].sort((a, b) => a.id.localeCompare(b.id));
}
export function visibleForChild(entries: RegistryEntry[], _allowCommunity = false) {
  // A legacy opt-in cannot enable unreviewed external games for a child.
  return entries.filter((entry) => entry.trust === 'official');
}
function rank(t: TrustLevel) {
  return ({ experimental: 0, community: 1, curated: 2, official: 3 } as const)[t];
}

export function mergeChildCatalog(bundled: RegistryEntry[], external: RegistryEntry[][]): RegistryEntry[] {
  const reserved = new Set(bundled.map((entry) => entry.id));
  const candidates = external.flatMap((registry) =>
    registry
      .filter(
        (entry) =>
          entry &&
          typeof entry.id === 'string' &&
          !reserved.has(entry.id) &&
          !entry.id.startsWith('aprincar.') &&
          /^[a-f0-9]{64}$/.test(entry.integrity) &&
          Array.isArray(entry.skills),
      )
      .map((entry) => ({
        ...entry,
        trust: entry.trust === 'experimental' ? ('experimental' as const) : ('community' as const),
      })),
  );
  return mergeRegistries(bundled, candidates);
}

export { officialNetwork, loadOfficialCatalog } from './network.ts';

export async function loadHubCatalog(localUrl: string, additionalUrls: string[], signal: AbortSignal) {
  const bundled = await loadOfficialCatalog(localUrl, signal);
  const listings: RegistryEntry[][] = [];
  for (const url of additionalUrls) {
    if (signal.aborted) break;
    listings.push(await loadPublicListing(url, signal));
  }
  return mergeChildCatalog(bundled, listings);
}
