import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { EvidenceEvent } from '../extension-contracts/src/types.ts';
import { LEARNING_TRAILS, getTrailProgress, nextTrailStep } from '../learning-engine/src/trails.ts';
import { getSkill } from '../skill-graph/src/index.ts';

const now = Date.parse('2026-11-29T12:00:00Z');
const trail = LEARNING_TRAILS[1]!;
const step = trail.steps[0]!;
const available = new Set(trail.steps.map((item) => item.gameId));
const success: EvidenceEvent = {
  id: 'e1',
  profileId: 'p1',
  gameId: step.gameId,
  skillId: step.skillId,
  sessionId: 's1',
  result: 'success',
  independent: true,
  assistance: 'none',
  difficulty: 0.5,
  confidence: 0.85,
  trust: 'official',
  occurredAt: '2026-11-29T10:00:00Z',
};

test('trail catalog uses unique IDs, registered skills and official manifests', () => {
  assert.equal(new Set(LEARNING_TRAILS.map((item) => item.id)).size, LEARNING_TRAILS.length);
  for (const item of LEARNING_TRAILS) {
    assert.ok(item.steps.length > 0);
    assert.equal(new Set(item.steps.map((entry) => entry.id)).size, item.steps.length);
    for (const entry of item.steps) {
      assert.ok(getSkill(entry.skillId));
      const manifest = JSON.parse(
        fs.readFileSync(
          new URL(
            '../../games/official/games/' + entry.gameId.replace('aprincar.', '') + '/manifest.json',
            import.meta.url,
          ),
          'utf8',
        ),
      );
      assert.equal(manifest.id, entry.gameId);
      const skills = [...manifest.contributes.skills, ...(manifest.contributes.secondarySkills ?? [])];
      assert.ok(skills.includes(entry.skillId));
    }
  }
});

test('only matching official success for the selected profile completes a step', () => {
  const invalid: EvidenceEvent[] = [
    { ...success, profileId: 'p2' },
    { ...success, trust: 'experimental' },
    { ...success, result: 'observed' },
    { ...success, result: 'failure' },
    { ...success, skillId: 'unrelated' },
    { ...success, occurredAt: '2099-01-01T00:00:00Z' },
  ];
  assert.equal(getTrailProgress(trail, 'p1', invalid, available, now)[0]?.completed, false);
  const progress = getTrailProgress(trail, 'p1', [success, success], available, now);
  assert.equal(progress.filter((item) => item.completed).length, 1);
  assert.equal(nextTrailStep(progress)?.step.id, trail.steps[1]?.id);
  assert.equal(getTrailProgress(trail, 'p2', [success], available, now)[0]?.completed, false);
});

test('review is optional, deterministic and ignores unavailable games', () => {
  const older = { ...success, occurredAt: '2026-11-20T10:00:00Z' };
  const progress = getTrailProgress(trail, 'p1', [older], new Set([step.gameId]), now);
  assert.equal(progress[0]?.review, true);
  assert.equal(nextTrailStep(progress)?.step.id, step.id);
  assert.equal(nextTrailStep(getTrailProgress(trail, 'p1', [older], new Set(), now)), undefined);
  const failure: EvidenceEvent = {
    ...success,
    id: 'e2',
    result: 'failure',
    occurredAt: '2026-11-29T11:00:00Z',
  };
  assert.equal(getTrailProgress(trail, 'p1', [success, failure], available, now)[0]?.review, true);
});
