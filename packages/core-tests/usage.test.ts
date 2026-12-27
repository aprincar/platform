import test from 'node:test';
import assert from 'node:assert/strict';
import { localDay, sumUsageSecondsForDay } from '../storage/src/usage.ts';

const localIso = (day: string, time: string) => new Date(`${day}T${time}`).toISOString();

test('counts recorded usage on the device local day', () => {
  const sessions = [
    { startedAt: localIso('2026-08-27', '10:00:00'), durationSeconds: 600 },
    { startedAt: localIso('2026-08-27', '11:00:00'), durationSeconds: 300 },
    { startedAt: localIso('2026-08-26', '11:00:00'), durationSeconds: 999 },
  ];
  assert.equal(sumUsageSecondsForDay(sessions, '2026-08-27'), 900);
  assert.equal(localDay(new Date('2026-08-27T23:30:00')), '2026-08-27');
});

test('splits sessions spanning local midnight without double counting', () => {
  const sessions = [{ startedAt: localIso('2026-08-26', '23:55:00'), durationSeconds: 600 }];
  assert.equal(sumUsageSecondsForDay(sessions, '2026-08-26'), 300);
  assert.equal(sumUsageSecondsForDay(sessions, '2026-08-27'), 300);
});

test('open sessions count only checkpointed duration and invalid rows are ignored', () => {
  const startedAt = localIso('2026-08-27', '10:00:00');
  assert.equal(
    sumUsageSecondsForDay(
      [
        { startedAt, durationSeconds: 15 },
        { startedAt },
        { startedAt, durationSeconds: -5 },
        { startedAt: 'invalid', durationSeconds: 500 },
      ],
      '2026-08-27',
    ),
    15,
  );
});

test('overlapping tabs and duplicate checkpoints do not inflate recorded daily time', () => {
  const sessions = [
    { startedAt: localIso('2026-08-27', '10:00:00'), durationSeconds: 600 },
    { startedAt: localIso('2026-08-27', '10:05:00'), durationSeconds: 600 },
    { startedAt: localIso('2026-08-27', '10:00:00'), durationSeconds: 600 },
    { startedAt: localIso('2026-08-27', '10:20:00'), durationSeconds: 60 },
  ];
  assert.equal(sumUsageSecondsForDay(sessions, '2026-08-27'), 960);
});

test('counts host segments and legacy sessions while ignoring SDK sessions', () => {
  const sessions = [
    { startedAt: localIso('2026-08-27', '10:00:00'), durationSeconds: 60, source: 'host' as const },
    { startedAt: localIso('2026-08-27', '10:00:00'), durationSeconds: 120, source: 'sdk' as const },
    { startedAt: localIso('2026-08-27', '10:02:00'), durationSeconds: 30 },
  ];
  assert.equal(sumUsageSecondsForDay(sessions, '2026-08-27'), 90);
});
