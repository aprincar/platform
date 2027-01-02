import type { ExtensionManifest, EvidenceEvent, TrustLevel } from '@aprincar/extension-contracts';
import {
  RuntimeBudget,
  validateGameMessagePayload,
  normalizeEvidenceOutcome,
  evidenceMetadataForStorage,
} from '@aprincar/game-sdk';
import { db } from '@aprincar/storage';
import { getSkill } from '@aprincar/skill-graph';
import { ProgressEngine, type PreparedProgress } from '@aprincar/progress-engine';
import { RewardEngine } from '@aprincar/reward-engine';
import { assessHandwriting, evaluateHandwriting } from '@aprincar/handwriting';

const progress = new ProgressEngine();
const rewards = new RewardEngine();

async function mutationSignature(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function createGameServices(profileId: string, gameId: string, trust: TrustLevel = 'official') {
  let sessionId: string | null = null;
  const budget = new RuntimeBudget();
  type PracticeSnapshot = { count: number; summary: PreparedProgress };
  const practice = new Map<string, PracticeSnapshot>();
  // One initial fold per declared, assessable skill. No derived metadata is
  // persisted or exported. A failed preload can be rebuilt on the first write.
  const preparePractice = async (id: string, manifest: ExtensionManifest) => {
    if (trust !== 'official') return;
    const skills = new Set([
      ...(manifest.contributes?.skills ?? []),
      ...(manifest.contributes?.secondarySkills ?? []),
    ]);
    for (const skillId of skills) {
      if (sessionId !== id) return;
      if (getSkill(skillId)?.evidenceMode !== 'assessable') continue;
      const rows = await db.evidence.where('[profileId+skillId]').equals([profileId, skillId]).toArray();
      if (sessionId === id)
        practice.set(skillId, { count: rows.length, summary: progress.prepare(profileId, skillId, rows) });
    }
  };
  const recordUsage = async (id: string, finish: boolean) => {
    await db.transaction('rw', [db.profiles, db.sessions], async () => {
      if (!(await db.profiles.get(profileId))) return;
      const row = await db.sessions.get(id);
      if (!row || row.endedAt) return;
      const now = new Date().toISOString();
      const durationSeconds = Math.max(
        row.durationSeconds ?? 0,
        Math.round((Date.parse(now) - Date.parse(row.startedAt)) / 1000),
      );
      await db.sessions.put({ ...row, durationSeconds, ...(finish ? { endedAt: now } : {}) });
    });
  };
  const checkpoint = async () => {
    if (sessionId) await recordUsage(sessionId, false);
  };
  const finish = async () => {
    if (!sessionId) return;
    const id = sessionId;
    sessionId = null;
    practice.clear();
    await recordUsage(id, true);
  };

  return {
    finish,
    checkpoint,
    async handle(message: { type: string; requestId?: string; payload?: any }, manifest: ExtensionManifest) {
      const validation = validateGameMessagePayload(message, manifest);
      if (!validation.ok) throw new Error(`Invalid game message: ${validation.error}`);

      if (manifest.id !== gameId) throw new Error('Game manifest identity mismatch');
      const profile = await db.profiles.get(profileId);
      if (!profile) throw new Error('Profile is no longer available');
      const canCopy =
        trust === 'official' &&
        gameId === 'aprincar.print-letters' &&
        typeof profile.age === 'number' &&
        Number.isInteger(profile.age) &&
        profile.age >= 5 &&
        profile.age <= 7;
      const p = message.payload ?? {};
      const requestId =
        message.type === 'evidence.submit' ||
        message.type === 'reward.request' ||
        message.type === 'storage.paintCommit'
          ? message.requestId
          : undefined;
      const signature = requestId
        ? await mutationSignature(
            message.type === 'storage.paintCommit'
              ? [message.type, p.action, p.id, p.existing, p.expectedRevision, p.value]
              : message.type === 'evidence.submit'
                ? [
                    message.type,
                    p.skillId,
                    p.result,
                    p.independent,
                    p.assistance,
                    p.difficulty,
                    p.confidence,
                    p.attempts,
                    p.metadata,
                  ]
                : p.proofVersion === 2
                  ? [message.type, p.reason, p.amount, p.proofVersion, p.evidenceId]
                  : [message.type, p.reason, p.amount],
          )
        : '';
      const getReceipt = async () => {
        if (!requestId) return undefined;
        const prior = await db.mutationReceipts.get([profileId, gameId, requestId]);
        if (prior && prior.signature !== signature)
          throw new Error('Request ID reused for a different mutation');
        return prior;
      };
      const saveReceipt = async (response: unknown) => {
        if (requestId) await db.mutationReceipts.add({ profileId, gameId, requestId, signature, response });
      };
      switch (message.type) {
        case 'game.ready':
          return { profile: { id: profileId }, gameId, trust };
        case 'session.start': {
          const started = () => (canCopy ? { sessionId, copyPractice: true } : { sessionId });
          if (sessionId) return started();
          const id = crypto.randomUUID();
          await db.transaction('rw', [db.profiles, db.settings, db.sessions], async () => {
            if (!(await db.profiles.get(profileId))) throw new Error('Profile is no longer available');
            const selected = (await db.settings.get('selectedProfile'))?.value;
            if (selected != null && selected !== profileId) throw new Error('Active profile changed');
            await db.sessions.put({
              id,
              profileId,
              extensionId: gameId,
              startedAt: new Date().toISOString(),
              source: 'sdk',
            });
          });
          sessionId = id;
          await preparePractice(id, manifest).catch(() => {
            if (sessionId === id) practice.clear();
          });
          return started();
        }
        case 'session.complete':
        case 'session.abandon': {
          const id = sessionId;
          await finish();
          return { sessionId: id };
        }
        case 'evidence.submit': {
          if (trust !== 'official') throw new Error('Only official games can submit evidence');
          const skillId = String(p.skillId ?? '');
          if (
            !manifest.contributes.skills.includes(skillId) &&
            !manifest.contributes.secondarySkills?.includes(skillId)
          )
            throw new Error('Game cannot emit evidence for undeclared skill');
          if (
            gameId === 'aprincar.print-letters' &&
            skillId === 'writing.copy-letter' &&
            (!canCopy ||
              p.metadata?.interaction !== 'copy-model' ||
              p.independent !== false ||
              !['matched', 'retry', 'inconclusive'].includes(p.metadata?.assessment))
          )
            throw new Error('Copy practice requires an eligible separate model');
          if (p.metadata?.interaction === 'copy-model' && (!canCopy || skillId !== 'writing.copy-letter'))
            throw new Error('Copy practice cannot be credited as tracing');
          const skill = getSkill(skillId);
          if (!skill) throw new Error('Unknown skill');
          const outcome = normalizeEvidenceOutcome(p, skill.evidenceMode === 'observational');
          const ev: EvidenceEvent = {
            id: crypto.randomUUID(),
            profileId,
            gameId,
            sessionId: sessionId ?? '',
            skillId,
            ...outcome,
            difficulty: Number(p.difficulty ?? 0.5),
            confidence: Number(p.confidence ?? 0.85),
            attempts: p.attempts === undefined ? undefined : Number(p.attempts),
            attemptsExplicit: p.attempts === undefined ? undefined : true,
            independenceExplicit:
              typeof p.independent === 'boolean' && p.assistance !== undefined ? true : undefined,
            metadata: evidenceMetadataForStorage(p.metadata, gameId, skillId),
            trust,
            occurredAt: new Date().toISOString(),
          };
          let budgetReserved = false;
          let pending: PracticeSnapshot | undefined;
          return db
            .transaction(
              'rw',
              [db.profiles, db.sessions, db.evidence, db.skillStates, db.mutationReceipts],
              async () => {
                if (!(await db.profiles.get(profileId))) throw new Error('Profile is no longer available');
                const prior = await getReceipt();
                if (prior) return prior.response;
                if (!sessionId) throw new Error('Start a session before submitting evidence');
                budget.consume('evidence');
                budgetReserved = true;
                const session = await db.sessions.get(ev.sessionId);
                if (
                  !session ||
                  session.endedAt ||
                  session.profileId !== profileId ||
                  session.extensionId !== gameId
                ) {
                  throw new Error('Evidence requires an active session for this profile and game');
                }
                if (validation.neutralColorDrop) {
                  // Keep the normal session, quota, transaction and replay checks.
                  // With no choice there is no event ID to spend on a reward.
                  const response = { accepted: true, affectsProgress: false };
                  await saveReceipt(response);
                  return response;
                }
                await db.evidence.add(ev);

                const priorPractice = practice.get(skillId);
                if (ev.result !== 'observed') {
                  // Evidence is append-only while a profile exists. A competing
                  // tab (including a previous release) changes the row count.
                  // Read it inside this same write transaction after add().
                  const source = db.evidence.where('[profileId+skillId]').equals([profileId, skillId]);
                  if (priorPractice && (await source.count()) === priorPractice.count + 1) {
                    const summary = priorPractice.summary.appendUnique(ev);
                    if (summary) pending = { count: priorPractice.count + 1, summary };
                  }
                  if (!pending) {
                    const rows = await source.toArray();
                    pending = { count: rows.length, summary: progress.prepare(profileId, skillId, rows) };
                  }
                  await db.skillStates.put(pending.summary.state);
                } else if (priorPractice) {
                  pending = { count: priorPractice.count + 1, summary: priorPractice.summary };
                }
                const response = {
                  accepted: true,
                  affectsProgress: ev.result !== 'observed',
                  evidenceId: ev.id,
                };
                await saveReceipt(response);
                return response;
              },
            )
            .then((response) => {
              // A failed state or receipt write must leave memory unchanged too.
              if (pending && sessionId === ev.sessionId) practice.set(skillId, pending);
              return response;
            })
            .catch((error: unknown) => {
              if (budgetReserved) budget.release('evidence');
              throw error;
            });
        }
        case 'reward.request': {
          if (trust !== 'official') throw new Error('Only official games can grant rewards');
          const event = rewards.grant({
            profileId,
            gameId,
            reason: String(p.reason ?? 'play'),
            amount: Number(p.amount ?? 1),
          });
          let budgetReserved = false;
          const currentSession = sessionId;
          return db
            .transaction(
              'rw',
              [db.profiles, db.sessions, db.evidence, db.rewards, db.mutationReceipts],
              async () => {
                if (!(await db.profiles.get(profileId))) throw new Error('Profile is no longer available');
                const legacyVersions = new Set(['1.1.0', '1.1.1', '1.1.2', '1.1.3', '1.1.4']);
                const requiresProof = [
                  '1.1.5',
                  '1.1.6',
                  '1.1.7',
                  '1.1.8',
                  '1.1.9',
                  '1.1.10',
                  '1.1.11',
                  '1.1.12',
                  '1.1.13',
                  '1.1.14',
                  '1.1.15',
                  '1.1.16',
                  '1.1.17',
                  '1.1.18',
                  '1.1.19',
                  '1.1.20',
                  '1.1.21',
                  '1.1.22',
                  '1.1.23',
                  '1.1.24',
                  '1.1.25',
                  '1.1.26',
                  '1.1.27',
                  '1.1.28',
                  '1.1.29',
                  '1.1.30',
                  '1.1.31',
                  '1.1.32',
                  '1.1.33',
                  '1.1.34',
                  '1.1.35',
                  '1.1.36',
                  '1.1.37',
                  '1.1.38',
                  '1.1.39',
                  '1.1.40',
                  '1.1.41',
                  '1.1.42',
                  '1.1.43',
                  '1.1.44',
                  '1.1.45-paint.1',
                  '1.1.46-basket.1',
                  '1.1.47-recovery.1',
                  '1.1.48-gallery.1',
                  '1.1.49-gesture.1',
                  '1.1.50-count.1',
                  '1.1.51-color.1',
                  '1.1.52-memory.1',
                  '1.1.53-write.1',
                  '1.1.54-tower.1',
                  '1.1.55-prewriting.1',
                  '1.1.56-actions.1',
                  '1.1.57-access.1',
                ].includes(manifest.version);
                if (!requiresProof && !legacyVersions.has(manifest.version))
                  throw new Error('Unrecognized official reward contract');
                if (requiresProof && p.proofVersion !== 2)
                  throw new Error('Reward evidence proof is required');
                const prior = await getReceipt();
                if (prior) return prior.response;
                if (!currentSession) throw new Error('Start a session before requesting a reward');
                const session = await db.sessions.get(currentSession);
                if (
                  !session ||
                  session.endedAt ||
                  session.profileId !== profileId ||
                  session.extensionId !== gameId
                )
                  throw new Error('Reward requires an active session for this profile and game');
                if (p.proofVersion === 2) {
                  const evidence = await db.evidence.get(p.evidenceId);
                  if (
                    !evidence ||
                    evidence.profileId !== profileId ||
                    evidence.gameId !== gameId ||
                    evidence.trust !== 'official' ||
                    evidence.metadata?.assessment === 'inconclusive' ||
                    evidence.metadata?.assessment === 'retry' ||
                    !['success', 'observed'].includes(evidence.result)
                  )
                    throw new Error('Reward evidence is not eligible');
                  if (evidence.sessionId !== currentSession) {
                    const origin = await db.sessions.get(evidence.sessionId);
                    if (
                      !origin ||
                      !origin.endedAt ||
                      origin.profileId !== profileId ||
                      origin.extensionId !== gameId
                    )
                      throw new Error('Reward evidence belongs to an active or unavailable session');
                  }
                  const claimed = await db.rewards
                    .where('profileId')
                    .equals(profileId)
                    .filter((reward) => reward.evidenceId === evidence.id)
                    .first();
                  if (claimed) throw new Error('Evidence has already received a reward');
                  event.evidenceId = evidence.id;
                }
                budget.consume('reward');
                budgetReserved = true;
                await db.rewards.add(event);
                await saveReceipt(event);
                return event;
              },
            )
            .catch((error: unknown) => {
              if (budgetReserved) budget.release('reward');
              throw error;
            });
        }
        case 'storage.get': {
          if (!manifest.permissions.includes('storage')) throw new Error('storage permission not declared');
          const key = `${profileId}:${gameId}:${p.key}`;
          return (await db.gameState.get(key))?.value ?? null;
        }
        case 'storage.set': {
          if (!manifest.permissions.includes('storage')) throw new Error('storage permission not declared');
          budget.consume('storageWrite');
          const key = `${profileId}:${gameId}:${p.key}`;
          await db
            .transaction('rw', [db.profiles, db.gameState], async () => {
              if (!(await db.profiles.get(profileId))) throw new Error('Profile is no longer available');
              if (
                gameId === 'aprincar.paint-free' &&
                String(p.key).startsWith('paint:') &&
                (await db.gameState.get(`${profileId}:${gameId}:system:paint-atomic-v1`))
              )
                throw new Error('Painting storage requires an atomic host operation');
              await db.gameState.put({
                id: key,
                profileId,
                extensionId: gameId,
                key: String(p.key),
                value: p.value,
                updatedAt: new Date().toISOString(),
              });
            })
            .catch((error: unknown) => {
              budget.release('storageWrite');
              throw error;
            });
          return { saved: true };
        }
        case 'storage.paintCommit': {
          if (
            trust !== 'official' ||
            gameId !== 'aprincar.paint-free' ||
            !manifest.permissions.includes('storage')
          )
            throw new Error('Atomic painting storage is unavailable');
          const currentSession = sessionId;
          if (!currentSession) throw new Error('Start a session before saving a painting');
          const prefix = `${profileId}:${gameId}:`;
          let budgetReserved = false;
          return db
            .transaction('rw', [db.profiles, db.sessions, db.gameState, db.mutationReceipts], async () => {
              if (!(await db.profiles.get(profileId))) throw new Error('Profile is no longer available');
              const session = await db.sessions.get(currentSession);
              if (
                !session ||
                session.endedAt ||
                session.profileId !== profileId ||
                session.extensionId !== gameId
              )
                throw new Error('Painting requires an active session for this profile and game');
              const prior = await getReceipt();
              if (prior) return prior.response;
              const indexRow = await db.gameState.get(`${prefix}paint:index`);
              const index = indexRow?.value as
                | { version?: unknown; ids?: unknown; pendingDelete?: unknown; pendingSave?: unknown }
                | undefined;
              if (
                indexRow &&
                (!index ||
                  (index.version !== undefined && index.version !== 1) ||
                  !Array.isArray(index.ids) ||
                  index.ids.some((id: unknown) => typeof id !== 'string') ||
                  new Set(index.ids).size !== index.ids.length ||
                  (index.pendingDelete != null && index.pendingSave != null) ||
                  (index.pendingDelete != null &&
                    (typeof index.pendingDelete !== 'string' || !index.ids.includes(index.pendingDelete))) ||
                  (index.pendingSave != null &&
                    (typeof index.pendingSave !== 'string' || index.ids.includes(index.pendingSave))))
              )
                throw new Error('Stored painting index is invalid');
              let ids: string[] = index ? [...(index.ids as string[])] : [];
              if (!index && (await db.gameState.get(`${prefix}paint:last`))) ids.push('last');
              const pending = index?.pendingDelete ?? index?.pendingSave;
              if (
                (pending != null && (p.action !== 'recover' || p.id !== pending)) ||
                (p.action === 'recover' && pending !== p.id)
              )
                throw new Error('Interrupted painting operation requires recovery');
              if (p.action === 'recover' && index?.pendingDelete != null) {
                const pending = index.pendingDelete as string;
                await db.gameState.delete(`${prefix}paint:${pending}`);
                ids = ids.filter((id) => id !== pending);
              }
              if (p.action === 'recover' && index?.pendingSave != null) {
                const pending = index.pendingSave as string;
                const saved = await db.gameState.get(`${prefix}paint:${pending}`);
                if (saved) {
                  const value = saved.value as { strokes?: unknown };
                  if (
                    !value ||
                    !Array.isArray(value.strokes) ||
                    value.strokes.some((stroke: any) => {
                      const points = Array.isArray(stroke) ? stroke : stroke?.points;
                      return (
                        !Array.isArray(points) ||
                        points.some(
                          (point: any) => !Number.isFinite(point?.x) || !Number.isFinite(point?.y),
                        ) ||
                        (!Array.isArray(stroke) &&
                          stroke.width !== undefined &&
                          (!Number.isFinite(stroke.width) || stroke.width <= 0)) ||
                        (!Array.isArray(stroke) &&
                          stroke.color !== undefined &&
                          !(typeof stroke.color === 'number' && Number.isFinite(stroke.color)) &&
                          !(typeof stroke.color === 'string' && /^#[0-9a-f]{6}$/i.test(stroke.color)))
                      );
                    })
                  )
                    throw new Error('Interrupted painting is invalid');
                  ids.push(pending);
                }
              }
              budget.consume('storageWrite');
              budgetReserved = true;
              const updatedAt = new Date().toISOString();
              const row = (key: string, value: unknown) => ({
                id: `${prefix}${key}`,
                profileId,
                extensionId: gameId,
                key,
                value,
                updatedAt,
              });
              let revision: string | undefined;
              if (p.action === 'save') {
                const exists = ids.includes(p.id);
                const drawing = await db.gameState.get(`${prefix}paint:${p.id}`);
                if ((p.existing && (!exists || !drawing)) || (!p.existing && (exists || drawing)))
                  throw new Error('Painting changed in another session');
                const previous = drawing?.value as { revision?: unknown } | undefined;
                if (p.existing && (previous?.revision ?? null) !== p.expectedRevision)
                  throw new Error('Painting changed in another session');
                revision = crypto.randomUUID();
                await db.gameState.put(row(`paint:${p.id}`, { ...p.value, revision }));
                if (!ids.includes(p.id)) ids.push(p.id);
              } else if (p.action === 'delete') {
                const drawing = await db.gameState.get(`${prefix}paint:${p.id}`);
                const previous = drawing?.value as { revision?: unknown } | undefined;
                if (drawing && (previous?.revision ?? null) !== p.expectedRevision)
                  throw new Error('Painting changed in another session');
                await db.gameState.delete(`${prefix}paint:${p.id}`);
                ids = ids.filter((id) => id !== p.id);
              }
              await db.gameState.put(row('paint:index', { version: 1, ids }));
              await db.gameState.put(row('system:paint-atomic-v1', { version: 1 }));
              const response = { saved: true, ids, ...(revision ? { revision } : {}) };
              await saveReceipt(response);
              return response;
            })
            .catch((error: unknown) => {
              if (budgetReserved) budget.release('storageWrite');
              throw error;
            });
        }
        case 'storage.advanceLevel': {
          if (trust !== 'official' || !manifest.permissions.includes('storage'))
            throw new Error('Round progress is unavailable');
          if (p.key === 'round-progress:symbols:v1' && gameId !== 'aprincar.color-match')
            throw new Error('Round progress variant is unavailable');
          const currentSession = sessionId;
          if (!currentSession) throw new Error('Start a session before advancing a level');
          const key = `${profileId}:${gameId}:${p.key}`;
          let budgetReserved = false;
          return db
            .transaction('rw', [db.profiles, db.sessions, db.gameState], async () => {
              if (!(await db.profiles.get(profileId))) throw new Error('Profile is no longer available');
              const session = await db.sessions.get(currentSession);
              if (
                !session ||
                session.endedAt ||
                session.profileId !== profileId ||
                session.extensionId !== gameId
              )
                throw new Error('Round progress requires an active session for this profile and game');
              const previous = await db.gameState.get(key);
              const value = previous?.value as { nextLevel?: unknown } | undefined;
              if (
                previous &&
                (!value ||
                  typeof value !== 'object' ||
                  !Number.isSafeInteger(value.nextLevel) ||
                  Number(value.nextLevel) < 1 ||
                  Number(value.nextLevel) > Number.MAX_SAFE_INTEGER)
              )
                throw new Error('Stored round progress is invalid');
              const nextLevel = Math.max(Number(value?.nextLevel ?? 1), p.nextLevel);
              if (previous && nextLevel === value?.nextLevel) return { saved: true, nextLevel };
              budget.consume('storageWrite');
              budgetReserved = true;
              await db.gameState.put({
                id: key,
                profileId,
                extensionId: gameId,
                key: p.key,
                value: { nextLevel },
                updatedAt: new Date().toISOString(),
              });
              return { saved: true, nextLevel };
            })
            .catch((error: unknown) => {
              if (budgetReserved) budget.release('storageWrite');
              throw error;
            });
        }
        case 'storage.remove': {
          if (!manifest.permissions.includes('storage')) throw new Error('storage permission not declared');
          budget.consume('storageWrite');
          await db
            .transaction('rw', [db.profiles, db.gameState], async () => {
              if (!(await db.profiles.get(profileId))) throw new Error('Profile is no longer available');
              if (
                gameId === 'aprincar.paint-free' &&
                String(p.key).startsWith('paint:') &&
                (await db.gameState.get(`${profileId}:${gameId}:system:paint-atomic-v1`))
              )
                throw new Error('Painting storage requires an atomic host operation');
              await db.gameState.delete(`${profileId}:${gameId}:${p.key}`);
            })
            .catch((error: unknown) => {
              budget.release('storageWrite');
              throw error;
            });
          return { removed: true };
        }
        case 'capability.request': {
          if (p.name === 'evidence.idempotent-v1' && trust === 'official')
            return { supported: true, version: 1 };
          if (p.name === 'handwriting.evaluate') {
            if (!manifest.permissions.includes('handwriting'))
              throw new Error('handwriting permission not declared');
            return p.payload?.includeAssessment === true
              ? assessHandwriting(p.payload)
              : evaluateHandwriting(p.payload);
          }
          if (p.name === 'haptics' && manifest.permissions.includes('haptics')) {
            navigator.vibrate?.(20);
            return { ok: true };
          }
          throw new Error('Capability not available');
        }
        case 'host.navigateBack':
          history.back();
          return { ok: true };
        default:
          throw new Error(`Unsupported game message: ${message.type}`);
      }
    },
  };
}
