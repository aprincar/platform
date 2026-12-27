// Evidence is scoped to the mechanics actually exercised. Draft builds
// remain silent. Each target contributes at most once per outcome per session,
// so an unsuccessful attempt cannot hide a later success.
export const literacySkills = Object.freeze({
  explore: 'literacy.letter.sound',
  listen: 'literacy.syllable.sound-match',
  word: 'literacy.word.assemble-model',
});

export function createLiteracyEvidence(sdk, { enabled = false, mode, host, catalog } = {}) {
  const emitted = new Set();
  const targets = {
    explore: new Map([...catalog.letters, ...catalog.phonemes, ...catalog.syllables].map(item => [item.id, item])),
    listen: new Map(catalog.syllables.map(item => [item.id, item])),
    word: new Map(catalog.words.map(item => [item.id, item])),
  };
  return {
    async record({ targetId, result, playback, attempts = 1 }) {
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
      const outcomeKey = JSON.stringify([targetId, result]);
      if (emitted.has(outcomeKey)) return false;
      emitted.add(outcomeKey);
      if (!(await host.start(mode)) || host.state !== 'started') {
        emitted.delete(outcomeKey);
        return false;
      }
      const independent = mode === 'listen' && attempts === 1;
      try {
        const response = await sdk.evidence.submit({
          skillId: literacySkills[mode],
          result,
          independent,
          assistance: independent ? 'none' : 'guided',
          difficulty: 0.5,
          confidence: 0.65,
          attempts,
          metadata: { targetId, catalogVersion: catalog.version, mechanic: mode },
        });
        return response?.accepted === true;
      } catch {
        // Do not retry automatically: an ack may be lost after persistence.
        return false;
      }
    },
  };
}
