// Evidence is scoped to the mechanics actually exercised. Draft builds
// remain silent. An assessed failure is recorded once per numbered attempt;
// observations and final successes contribute at most once per target/session.
export const literacySkills = Object.freeze({
  explore: 'literacy.letter.sound',
  listen: 'literacy.syllable.sound-match',
  word: 'literacy.word.assemble-model',
});

export function createLiteracyEvidence(sdk, { enabled = false, mode, host, catalog } = {}) {
  const emitted = new Set();
  const confirmed = new Set();
  const pendingRequests = new Map();
  const targets = {
    explore: new Map([...catalog.letters, ...catalog.phonemes, ...catalog.syllables].map(item => [item.id, item])),
    listen: new Map(catalog.syllables.map(item => [item.id, item])),
    word: new Map(catalog.words.map(item => [item.id, item])),
  };
  const keyFor = (targetId, result, attempts) => JSON.stringify([targetId, result, result === 'failure' ? attempts : null]);
  return {
    wasRecorded({ targetId, result, attempts = 1 }) {
      return confirmed.has(keyFor(targetId, result, attempts));
    },
    async record({ targetId, result, playback, attempts = 1, audioReplayed = false }) {
      if (typeof audioReplayed !== 'boolean' || (mode !== 'listen' && audioReplayed)) return false;
      if (!enabled || !Object.hasOwn(literacySkills, mode) ||
          !Number.isInteger(attempts) || attempts < 1 || attempts > 50) return false;
      const target = targets[mode].get(targetId);
      if (!target) return false;
      const clip = catalog.clips[target.audioId];
      if (mode !== 'word' && (clip?.status !== 'approved' ||
          playback?.status !== 'played' || playback.clipId !== target.audioId)) return false;
      if (mode === 'explore' ? result !== 'observed' : !['success', 'failure'].includes(result)) return false;
      // Distinct outcomes are useful practice history; retries of the same
      // outcome remain suppressed while its acknowledgement is unresolved.
      const outcomeKey = keyFor(targetId, result, attempts);
      if (emitted.has(outcomeKey)) return false;
      emitted.add(outcomeKey);
      if (!(await host.start(mode)) || host.state !== 'started') {
        emitted.delete(outcomeKey);
        return false;
      }
      // Do not submit to an older host: the bundled bridge itself can retry,
      // and an old host may not have a receipt for the supplied request ID.
      let capability;
      try {
        capability = await sdk.capability?.request('evidence.idempotent-v1');
      } catch {
        capability = null;
      }
      if (capability?.supported !== true || capability.version !== 1) {
        emitted.delete(outcomeKey);
        return false;
      }
      const independent = mode === 'listen' && attempts === 1 && !audioReplayed;
      const proposedPayload = {
        skillId: literacySkills[mode],
        result,
        independent,
        assistance: independent ? 'none' : 'guided',
        difficulty: 0.5,
        confidence: 0.65,
        attempts,
        metadata: {
          targetId, catalogVersion: String(catalog.version), mechanic: mode,
          ...(mode === 'listen' ? { audioReplayed, visualCueShown: false } : {}),
        },
      };
      let request = pendingRequests.get(outcomeKey);
      if (!request) {
        request = { requestId: crypto.randomUUID(), payload: proposedPayload };
        pendingRequests.set(outcomeKey, request);
      }
      let response;
      try {
        response = await sdk.evidence.submit(request.payload, request.requestId);
      } catch (error) {
        // Retry only an ambiguous transport failure. The host receipt binds
        // this ID to the exact payload, so a lost ACK cannot duplicate it.
        if (['Game host request timed out', 'Game host connection failed'].includes(error?.message)) {
          try { response = await sdk.evidence.submit(request.payload, request.requestId); } catch { /* uncertain */ }
        }
      }
      if (response?.accepted === true) { confirmed.add(outcomeKey); return true; }
      // A later explicit retry must use the exact same ID and payload.
      emitted.delete(outcomeKey);
      return false;
    },
  };
}
