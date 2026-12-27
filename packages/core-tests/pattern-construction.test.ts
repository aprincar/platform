import test from 'node:test';
import assert from 'node:assert/strict';
import { ProgressEngine } from '../progress-engine/src/index.ts';
import type { EvidenceEvent } from '../extension-contracts/src/types.ts';

for (const length of [2, 3]) {
  const skillId = length === 2 ? 'logic.patterns.ab' : 'logic.patterns.abc';
  test(`two lucky responses never establish proficiency in ${skillId}`, () => {
    const engine = new ProgressEngine();
    const success = (index: number, assessment: string): EvidenceEvent => ({
      id: 'event' + index,
      profileId: 'teste',
      gameId: 'aprincar.pattern-play',
      sessionId: 'session' + index,
      skillId,
      result: 'success',
      attempts: 1,
      attemptsExplicit: true,
      independenceExplicit: true,
      independent: true,
      assistance: 'none',
      trust: 'official',
      difficulty: 1,
      confidence: 1,
      occurredAt: new Date(1000 * index).toISOString(),
      metadata: { patternLength: length, assessment },
    });
    // Take even the upper bound, two fully independent successes on two
    // visits. A switch of task does not create a new game context.
    for (const a of ['pattern-gap', 'pattern-construction'])
      for (const b of ['pattern-gap', 'pattern-construction']) {
        const events = [success(1, a), success(2, b)];
        const result = engine.calculate('teste', skillId, events);
        assert.equal(result.evidenceCount, 2);
        assert.equal(result.contextCount, 1);
        assert.equal(result.independentSuccesses, 2);
        assert.ok(['exploring', 'developing'].includes(result.state));
        const other = engine.calculate(
          'teste',
          length === 2 ? 'logic.patterns.abc' : 'logic.patterns.ab',
          events,
        );
        assert.equal(other.evidenceCount, 0);
      }
  });
}
