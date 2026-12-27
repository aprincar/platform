import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { EvidenceEvent } from '../extension-contracts/src/types.ts';
import {
  LEARNING_TRAILS,
  createTrailEvidenceCollector,
  getTrailProgress,
  nextTrailStep,
  officialLiteracyGameIds,
  resolveLearningTrail,
  summarizeLearningTrails,
} from '../learning-engine/src/trails.ts';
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

test('review spacing grows only after independent practice on distinct days', () => {
  const day = 24 * 60 * 60 * 1000;
  const first = { ...success, occurredAt: new Date(now - 3 * day).toISOString() };
  const second = {
    ...first,
    id: 'e2',
    sessionId: 's2',
    occurredAt: new Date(now - 2 * day).toISOString(),
  };
  const sameDay = { ...second, id: 'e3', sessionId: 's3' };
  const progress = getTrailProgress(trail, 'p1', [second, sameDay, first, first], available, now);
  assert.equal(progress[0]?.reviewDueAt, now + 12 * day);
  assert.equal(progress[0]?.review, false);
  const third = {
    ...second,
    id: 'e4',
    sessionId: 's4',
    occurredAt: new Date(now).toISOString(),
  };
  const later = getTrailProgress(trail, 'p1', [third, second, first], available, now);
  assert.equal(later[0]?.reviewDueAt, now + 21 * day);
});

test('assisted practice shortens review and a subsequent failure takes precedence', () => {
  const day = 24 * 60 * 60 * 1000;
  const assisted: EvidenceEvent = {
    ...success,
    id: 'e2',
    sessionId: 's2',
    independent: false,
    assistance: 'hint',
    occurredAt: new Date(now).toISOString(),
  };
  const pending = getTrailProgress(trail, 'p1', [success, assisted], available, now);
  assert.equal(pending[0]?.reviewReason, 'assisted-practice');
  assert.equal(pending[0]?.reviewDueAt, now + 2 * day);
  const failure: EvidenceEvent = { ...assisted, id: 'e3', result: 'failure' };
  const progress = getTrailProgress(trail, 'p1', [failure, assisted, success], available, now);
  assert.equal(progress[0]?.completed, true);
  assert.equal(progress[0]?.review, true);
  assert.equal(progress[0]?.reviewReason, 'recent-failure');
});

test('review priority favors recent difficulties without blocking unfinished practice', () => {
  const rows = trail.steps.map((item) => ({
    step: item,
    available: true,
    completed: true,
    review: true,
    reviewReason: 'scheduled-practice' as const,
    reviewDueAt: now - 1000,
  }));
  const urgent = { ...rows[1]!, reviewReason: 'recent-failure' as const, reviewDueAt: now };
  assert.equal(nextTrailStep([rows[0]!, urgent])?.step.id, urgent.step.id);
  const unfinished = { ...rows[2]!, completed: false, review: false };
  assert.equal(nextTrailStep([rows[0]!, urgent, unfinished])?.step.id, unfinished.step.id);
});

test('literacy expansion is visible only for official entries declaring the matching skills', () => {
  const listening = {
    id: 'aprincar.syllable-listening',
    trust: 'experimental' as const,
    skills: ['literacy.syllable.sound-match'],
  };
  const wrong = { ...listening, trust: 'official' as const, skills: ['reading.decode-syllable'] };
  const explorer = {
    id: 'aprincar.letter-sound-explorer',
    trust: 'official' as const,
    skills: ['literacy.letter.sound'],
  };
  const word = {
    id: 'aprincar.word-builder',
    trust: 'official' as const,
    skills: ['literacy.word.assemble-model'],
  };
  assert.equal(resolveLearningTrail('literacy', [listening, wrong])?.steps.length, 2);
  assert.deepEqual(officialLiteracyGameIds([listening, wrong, explorer, word]), [explorer.id, word.id]);
  const promoted = { ...listening, trust: 'official' as const };
  const expanded = resolveLearningTrail('literacy', [promoted, explorer, word]);
  assert.equal(expanded?.steps.length, 4);
  assert.deepEqual(
    expanded?.steps.slice(2).map((item) => item.gameId),
    [promoted.id, word.id],
  );
  assert.equal(resolveLearningTrail('quantities', [promoted])?.steps.length, 3);
});

test('parent summaries show only official available steps for the selected profile', () => {
  const registry = trail.steps.map((item) => ({
    id: item.gameId,
    trust: 'official' as const,
    skills: [item.skillId],
  }));
  const older = { ...success, occurredAt: '2026-11-20T10:00:00Z' };
  const summary = summarizeLearningTrails('p1', [older, { ...success, profileId: 'p2' }], registry, now);
  assert.equal(summary.length, 1);
  assert.equal(summary[0]?.worldId, trail.worldId);
  assert.equal(summary[0]?.completed, 1);
  assert.equal(summary[0]?.due, 1);
  assert.equal(summary[0]?.nextTitle, trail.steps[1]?.title);
  const other = summarizeLearningTrails('p2', [older], registry, now);
  assert.equal(other[0]?.completed, 0);
  assert.equal(other[0]?.due, 0);
  assert.deepEqual(
    summarizeLearningTrails(
      'p1',
      [older],
      registry.map((entry) => ({
        ...entry,
        trust: 'experimental' as const,
      })),
      now,
    ),
    [],
  );
});

test('paged practice preserves prior successes and conservative ties without exposing another profile', () => {
  const rows: EvidenceEvent[] = [
    success,
    { ...success, id: 'e2', result: 'failure' },
    { ...success, id: 'e3', sessionId: 's2', result: 'observed' },
    { ...success, id: 'e4', sessionId: 's3', occurredAt: 'not a date' },
    { ...success, id: 'e5', sessionId: 's4', occurredAt: new Date(now + 1).toISOString() },
    { ...success, id: 'e6', sessionId: 's5', trust: 'experimental' },
    { ...success, id: 'e7', sessionId: 's6', profileId: 'p2' },
    { ...success, id: 'e8', sessionId: 's7', trust: undefined },
  ];
  const raw = getTrailProgress(trail, 'p1', rows, available, now);
  assert.equal(raw[0]?.reviewReason, 'recent-failure');
  assert.equal(raw[0]?.completed, true);
  for (const input of [rows, [...rows].reverse()]) {
    const collector = createTrailEvidenceCollector('p1', now);
    for (const event of input) collector.add([event]);
    const summary = collector.finish();
    assert.equal(summary.byStep.size, 1);
    assert.deepEqual(getTrailProgress(trail, 'p1', summary, available, now), raw);
    assert.deepEqual(
      getTrailProgress(trail, 'p2', summary, available, now),
      getTrailProgress(trail, 'p2', [], available, now),
    );
  }
});

test('review intervals use distinct practice days across page boundaries', () => {
  for (const days of [1, 2, 3, 10]) {
    const rows = Array.from({ length: days * 12 }, (_, index) => ({
      ...success,
      id: 'row-' + index,
      sessionId: 'session-' + index,
      occurredAt: new Date(now - Math.floor(index / 12) * 86400000).toISOString(),
    }));
    const collector = createTrailEvidenceCollector('p1', now);
    for (let i = 0; i < rows.length; i += 7) collector.add(rows.slice(i, i + 7));
    const summary = collector.finish();
    const result = getTrailProgress(trail, 'p1', summary, available, now);
    assert.deepEqual(result, getTrailProgress(trail, 'p1', rows, available, now));
    assert.equal(result[0]?.reviewDueAt, now + Math.min(days, 3) * 7 * 86400000);
  }
});
