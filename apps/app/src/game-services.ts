import type { ExtensionManifest, EvidenceEvent, TrustLevel } from '@aprincar/extension-contracts';
import { RuntimeBudget, validateGameMessagePayload, normalizeEvidenceOutcome } from '@aprincar/game-sdk';
import { db } from '@aprincar/storage';
import { getSkill } from '@aprincar/skill-graph';
import { ProgressEngine } from '@aprincar/progress-engine';
import { RewardEngine } from '@aprincar/reward-engine';
import { evaluateHandwriting } from '@aprincar/handwriting';

const progress = new ProgressEngine();
const rewards = new RewardEngine();

export function createGameServices(profileId: string, gameId: string, trust: TrustLevel = 'official') {
  let sessionId: string | null = null;
  const budget = new RuntimeBudget();
  // GameHost serializes messages. Remember only successful mutations for this
  // runtime: the existing evidence/reward budgets bound the number of entries.
  const completed = new Map<string, { signature: string; response: unknown }>();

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
    await recordUsage(id, true);
  };

  return {
    finish,
    checkpoint,
    async handle(message: { type: string; requestId?: string; payload?: any }, manifest: ExtensionManifest) {
      const validation = validateGameMessagePayload(message);
      if (!validation.ok) throw new Error(`Invalid game message: ${validation.error}`);

      if (manifest.id !== gameId) throw new Error('Game manifest identity mismatch');
      if (!(await db.profiles.get(profileId))) throw new Error('Profile is no longer available');
      const p = message.payload ?? {};
      const requestId =
        message.type === 'evidence.submit' || message.type === 'reward.request'
          ? message.requestId
          : undefined;
      const signature = requestId
        ? message.type === 'evidence.submit'
          ? JSON.stringify([
              message.type,
              p.skillId,
              p.result,
              p.independent,
              p.assistance,
              p.difficulty,
              p.confidence,
              p.attempts,
              p.metadata,
            ])
          : JSON.stringify([message.type, p.reason, p.amount])
        : '';
      const prior = requestId ? completed.get(requestId) : undefined;
      if (prior) {
        if (prior.signature !== signature) throw new Error('Request ID reused for a different mutation');
        return prior.response;
      }
      const complete = (response: unknown) => {
        if (requestId) completed.set(requestId, { signature, response });
        return response;
      };
      switch (message.type) {
        case 'game.ready':
          return { profile: { id: profileId }, gameId, trust };
        case 'session.start': {
          if (sessionId) return { sessionId };
          const id = crypto.randomUUID();
          await db.transaction('rw', [db.profiles, db.sessions], async () => {
            if (!(await db.profiles.get(profileId))) throw new Error('Profile is no longer available');
            await db.sessions.put({
              id,
              profileId,
              extensionId: gameId,
              startedAt: new Date().toISOString(),
            });
          });
          sessionId = id;
          return { sessionId };
        }
        case 'session.complete':
        case 'session.abandon': {
          const id = sessionId;
          await finish();
          return { sessionId: id };
        }
        case 'evidence.submit': {
          if (!sessionId) throw new Error('Start a session before submitting evidence');
          budget.consume('evidence');
          const skillId = String(p.skillId ?? '');
          if (
            !manifest.contributes.skills.includes(skillId) &&
            !manifest.contributes.secondarySkills?.includes(skillId)
          )
            throw new Error('Game cannot emit evidence for undeclared skill');
          const skill = getSkill(skillId);
          if (!skill) throw new Error('Unknown skill');
          const outcome = normalizeEvidenceOutcome(
            p,
            trust === 'experimental' || skill.evidenceMode === 'observational',
          );
          const ev: EvidenceEvent = {
            id: crypto.randomUUID(),
            profileId,
            gameId,
            sessionId,
            skillId,
            ...outcome,
            difficulty: Number(p.difficulty ?? 0.5),
            confidence: Number(p.confidence ?? 0.85),
            attempts: Number(p.attempts ?? 1),
            metadata: p.metadata,
            trust,
            occurredAt: new Date().toISOString(),
          };
          await db.transaction('rw', [db.profiles, db.sessions, db.evidence, db.skillStates], async () => {
            if (!(await db.profiles.get(profileId))) throw new Error('Profile is no longer available');
            const session = await db.sessions.get(ev.sessionId);
            if (
              !session ||
              session.endedAt ||
              session.profileId !== profileId ||
              session.extensionId !== gameId
            ) {
              throw new Error('Evidence requires an active session for this profile and game');
            }
            await db.evidence.add(ev);

            if (trust !== 'experimental' && ev.result !== 'observed') {
              const evidence = await db.evidence
                .where('[profileId+skillId]')
                .equals([profileId, skillId])
                .toArray();
              await db.skillStates.put(progress.calculate(profileId, skillId, evidence));
            }
          });
          return complete({
            accepted: true,
            affectsProgress: trust !== 'experimental' && ev.result !== 'observed',
          });
        }
        case 'reward.request': {
          if (trust === 'experimental') throw new Error('Experimental games cannot grant rewards');
          budget.consume('reward');
          const event = rewards.grant({
            profileId,
            gameId,
            reason: String(p.reason ?? 'play'),
            amount: Number(p.amount ?? 1),
          });
          await db.transaction('rw', [db.profiles, db.rewards], async () => {
            if (!(await db.profiles.get(profileId))) throw new Error('Profile is no longer available');
            await db.rewards.add(event);
          });
          return complete(event);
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
          await db.transaction('rw', [db.profiles, db.gameState], async () => {
            if (!(await db.profiles.get(profileId))) throw new Error('Profile is no longer available');
            await db.gameState.put({
              id: key,
              profileId,
              extensionId: gameId,
              key: String(p.key),
              value: p.value,
              updatedAt: new Date().toISOString(),
            });
          });
          return { saved: true };
        }
        case 'storage.remove': {
          if (!manifest.permissions.includes('storage')) throw new Error('storage permission not declared');
          budget.consume('storageWrite');
          await db.transaction('rw', [db.profiles, db.gameState], async () => {
            if (!(await db.profiles.get(profileId))) throw new Error('Profile is no longer available');
            await db.gameState.delete(`${profileId}:${gameId}:${p.key}`);
          });
          return { removed: true };
        }
        case 'capability.request': {
          if (p.name === 'handwriting.evaluate') {
            if (!manifest.permissions.includes('handwriting'))
              throw new Error('handwriting permission not declared');
            return evaluateHandwriting(p.payload);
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
