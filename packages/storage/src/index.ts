import Dexie, { type EntityTable } from 'dexie';
export { liveQuery } from 'dexie';
import { readProfileCopy } from './restore.ts';
import type {
  EvidenceEvent,
  ResolvedExtension,
  RegistryEntry,
  RewardEvent,
  SkillState,
} from '../../extension-contracts/src/types.ts';
export interface ChildProfile {
  id: string;
  name: string;
  age?: number;
  /** Adult permission for optional practice at this age, never evidence of mastery. */
  cursiveReadyAge?: number;
  avatar: string;
  interests?: string[];
  focusSkills?: string[];
  dailyGoalMinutes?: number;
  createdAt: string;
}
export interface LibraryItem {
  id: string;
  profileId: string;
  extensionId: string;
  version: string;
  favorite: boolean;
  addedAt: string;
}
export interface GameStateRow {
  id: string;
  profileId: string;
  extensionId: string;
  key: string;
  value: unknown;
  updatedAt: string;
}
export interface SettingRow {
  key: string;
  value: unknown;
}
export interface GameSessionRow {
  id: string;
  profileId: string;
  extensionId: string;
  startedAt: string;
  endedAt?: string;
  durationSeconds?: number;
  source?: 'host' | 'sdk';
}
export interface MissionHistoryRow {
  id: string;
  profileId: string;
  missionId: string;
  worldId: string;
  skills: string[];
  completedAt: string;
}
export interface ExtensionCacheRow extends ResolvedExtension {
  key: string;
}
export interface MutationReceipt {
  profileId: string;
  gameId: string;
  requestId: string;
  signature: string;
  response: unknown;
}
export class AprincarDatabase extends Dexie {
  profiles!: EntityTable<ChildProfile, 'id'>;
  library!: EntityTable<LibraryItem, 'id'>;
  evidence!: EntityTable<EvidenceEvent, 'id'>;
  skillStates!: EntityTable<SkillState, 'skillId'>;
  rewards!: EntityTable<RewardEvent, 'id'>;
  gameState!: EntityTable<GameStateRow, 'id'>;
  extensionCache!: EntityTable<ExtensionCacheRow, 'key'>;
  settings!: EntityTable<SettingRow, 'key'>;
  sessions!: EntityTable<GameSessionRow, 'id'>;
  missionHistory!: EntityTable<MissionHistoryRow, 'id'>;
  mutationReceipts!: EntityTable<MutationReceipt, 'requestId'>;
  constructor() {
    super('aprincar');
    this.version(1).stores({
      profiles: 'id,createdAt',
      library: 'id,profileId,extensionId',
      evidence: 'id,[profileId+skillId],profileId,skillId,gameId,occurredAt',
      skillStates: '[profileId+skillId],profileId,skillId',
      rewards: 'id,profileId,gameId',
      gameState: 'id,[profileId+extensionId+key]',
      extensionCache: 'key,manifest.id,manifest.version',
      settings: 'key',
      sessions: 'id,profileId,extensionId,startedAt',
    });
    this.version(2).stores({
      missionHistory: 'id,profileId,missionId,completedAt',
    });
    this.version(3).stores({
      mutationReceipts: '[profileId+gameId+requestId],profileId',
    });
    // Additive only. Older Workers can still read and write the same rows.
    this.version(4).stores({
      evidence:
        'id,[profileId+skillId],profileId,skillId,gameId,occurredAt,[profileId+id],[profileId+skillId+occurredAt+id],[profileId+skillId+trust]',
    });
  }
}
export const db = new AprincarDatabase();
export const offlineDownloadRevision = (
  entry: Pick<RegistryEntry, 'version' | 'integrity' | 'manifestIntegrity'>,
) => JSON.stringify([entry.version, entry.integrity, entry.manifestIntegrity ?? null]);

/** Keeps the version just saved and the one before it. Older ones only use space. */
export async function pruneGameVersions(id: string, currentKey: string) {
  const older = (await db.extensionCache.where('manifest.id').equals(id).toArray())
    .filter((row) => row.key !== currentKey)
    .sort((a, b) => b.resolvedAt.localeCompare(a.resolvedAt));
  await db.extensionCache.bulkDelete(older.slice(1).map((row) => row.key));
}

export const extensionCacheAdapter = {
  async get(key: string) {
    const row = await db.extensionCache.get(key);
    return row
      ? { manifest: row.manifest, html: row.html, source: row.source, resolvedAt: row.resolvedAt }
      : null;
  },
  async put(
    key: string,
    value: ResolvedExtension,
    entry?: Pick<RegistryEntry, 'id' | 'version' | 'integrity' | 'manifestIntegrity'>,
  ) {
    // A removed download must not reappear when an already-running game
    // finishes fetching in another tab. It can still play the verified bytes
    // for this session, but no longer persists them until explicitly requested.
    await db.transaction('rw', [db.settings, db.extensionCache], async () => {
      if ((await db.settings.get(`offlineDownloadIntentV1:${value.manifest.id}`))?.value === false) return;
      const revision = await db.settings.get(`offlineDownloadRevisionV1:${value.manifest.id}`);
      // A game may finish downloading after a newer explicit offline request.
      // It can play its verified bytes, but must not replace that download.
      if (
        revision &&
        (!entry || entry.id !== value.manifest.id || revision.value !== offlineDownloadRevision(entry))
      )
        return;
      await db.extensionCache.put({ ...value, key });
      await pruneGameVersions(value.manifest.id, key);
    });
  },
  async remove(key: string) {
    await db.extensionCache.delete(key);
  },
};
export async function persistStorage() {
  if (navigator.storage?.persist) return navigator.storage.persist();
  return false;
}

// These stores contain only profile data. Shared downloads and the parent's
// device settings must survive even when deleting the last profile.
const profileStores = [
  db.profiles,
  db.library,
  db.evidence,
  db.skillStates,
  db.rewards,
  db.gameState,
  db.sessions,
  db.missionHistory,
  db.mutationReceipts,
];

async function checkAuthorization(authorization: string | null | undefined) {
  const saved = (await db.settings.get('parentPin'))?.value;
  if (JSON.stringify(saved) !== authorization) throw new Error('Parent authorization expired');
}

export class ProfileListChangedError extends Error {}

export async function deleteAllChildProfiles(
  confirmedProfiles: ReadonlyArray<Pick<ChildProfile, 'id' | 'name'>>,
  authorization: string,
) {
  await db.transaction('rw', [...profileStores, db.settings], async () => {
    if (!authorization) throw new Error('Parent authorization required');
    await checkAuthorization(authorization);
    // Compare under the same write lock as deletion. A new profile in another
    // tab must never be included in a confirmation the adult already gave.
    const expected = new Map(confirmedProfiles.map(({ id, name }) => [id, name]));
    const current = await db.profiles.toArray();
    if (
      !expected.size ||
      current.length !== expected.size ||
      current.some(({ id, name }) => expected.get(id) !== name)
    ) {
      throw new ProfileListChangedError();
    }
    for (const table of profileStores) await table.clear();
    await db.settings.delete('selectedProfile');
    await db.settings.where('key').startsWithAnyOf('dailyLimit:', 'usageClock:').delete();
  });
}

export async function deleteChildProfile(profileId: string, authorization?: string) {
  await db.transaction('rw', [...profileStores, db.settings], async () => {
    await checkAuthorization(authorization);
    await db.library.where('profileId').equals(profileId).delete();
    await db.evidence.where('profileId').equals(profileId).delete();
    await db.skillStates.where('profileId').equals(profileId).delete();
    await db.rewards.where('profileId').equals(profileId).delete();
    await db.gameState.filter((row) => row.profileId === profileId).delete();
    await db.sessions.where('profileId').equals(profileId).delete();
    await db.missionHistory.where('profileId').equals(profileId).delete();
    await db.mutationReceipts.where('profileId').equals(profileId).delete();
    await db.settings.delete(`dailyLimit:${profileId}`);
    await db.settings.delete(`usageClock:${profileId}`);
    await db.profiles.delete(profileId);
    if ((await db.settings.get('selectedProfile'))?.value === profileId) {
      const next = await db.profiles.toCollection().first();
      if (next) await db.settings.put({ key: 'selectedProfile', value: next.id });
      else await db.settings.delete('selectedProfile');
    }
  });
}

export async function exportLocalProfileData(authorization: string) {
  return db.transaction(
    'r',
    [
      db.profiles,
      db.library,
      db.evidence,
      db.skillStates,
      db.rewards,
      db.gameState,
      db.sessions,
      db.missionHistory,
      db.settings,
    ],
    async () => {
      await checkAuthorization(authorization);
      const dailyLimits = await db.settings.where('key').startsWith('dailyLimit:').toArray();
      return {
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        profiles: await db.profiles.toArray(),
        library: await db.library.toArray(),
        evidence: await db.evidence.toArray(),
        skillStates: await db.skillStates.toArray(),
        rewards: await db.rewards.toArray(),
        gameState: await db.gameState.toArray(),
        sessions: await db.sessions.toArray(),
        missionHistory: await db.missionHistory.toArray(),
        dailyLimits,
      };
    },
  );
}

/**
 * Adds the children of an exported copy that this browser does not have.
 * A child already here is never changed, and a failure writes nothing.
 */
export async function restoreLocalProfileData(data: unknown, authorization: string) {
  const { profiles, rows, limits } = readProfileCopy(data);
  return db.transaction('rw', [...profileStores, db.settings], async () => {
    await checkAuthorization(authorization);
    const present = new Set(await db.profiles.toCollection().primaryKeys());
    const names = (known: boolean) =>
      profiles.filter((row) => present.has(row.id as string) === known).map((row) => row.name as string);
    for (const [name, list] of [['profiles', profiles] as const, ...Object.entries(rows)])
      await db
        .table(name)
        .bulkAdd(
          list.filter((row) => !present.has((name === 'profiles' ? row.id : row.profileId) as string)),
        );
    for (const [profileId, value] of limits)
      if (!present.has(profileId)) await db.settings.put({ key: `dailyLimit:${profileId}`, value });
    return { restored: names(false), alreadyHere: names(true) };
  });
}

export { InvalidProfileCopyError } from './restore.ts';
export * from './usage.ts';

export { visitProfileEvidence, readSkillHistory, type HistoryRequest } from './evidence.ts';
