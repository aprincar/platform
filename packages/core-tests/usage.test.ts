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

test('detects wall-clock discontinuity without treating ordinary elapsed time as a change', async () => {
  const { usageClockDiscontinuity, usageClockRollback } = await import('../storage/src/usage.ts');
  const previous = { wall: Date.parse('2026-12-26T23:59:59Z'), monotonic: 1000 };
  assert.equal(usageClockDiscontinuity(previous, { wall: previous.wall + 3000, monotonic: 4000 }), false);
  assert.equal(
    usageClockDiscontinuity(previous, { wall: previous.wall + 86_400_000, monotonic: 4000 }),
    true,
  );
  assert.equal(
    usageClockDiscontinuity(previous, { wall: previous.wall - 86_400_000, monotonic: 4000 }),
    true,
  );
  const noon = { wall: new Date('2026-12-26T12:00:00').getTime(), monotonic: 1000 };
  // A laptop closed for an hour resumes the same page on the same day.
  assert.equal(usageClockDiscontinuity(noon, { wall: noon.wall + 3_600_000, monotonic: 2000 }), false);
  assert.equal(usageClockDiscontinuity(noon, { wall: noon.wall - 3_600_000, monotonic: 2000 }), true);
  assert.equal(usageClockDiscontinuity(previous, { wall: NaN, monotonic: 4000 }), true);
  assert.equal(usageClockRollback(previous.wall, previous.wall - 200_000), true);
  assert.equal(usageClockRollback(previous.wall, previous.wall + 86_400_000), false);
  const nearMidnight = new Date('2026-12-26T23:59:50').getTime();
  const afterMidnight = new Date('2026-12-27T00:00:05').getTime();
  assert.equal(
    usageClockDiscontinuity(
      { wall: nearMidnight, monotonic: 1000 },
      { wall: afterMidnight, monotonic: 2000 },
    ),
    true,
  );
  assert.equal(
    usageClockDiscontinuity(
      { wall: nearMidnight, monotonic: 1000 },
      { wall: afterMidnight, monotonic: 16000 },
    ),
    false,
  );
  assert.equal(usageClockRollback(afterMidnight, nearMidnight), true);
});

test('a visit shows the time on screen, not the seconds recorded at the last reload', async () => {
  const { playedSeconds } = await import('../storage/src/usage.ts');
  const at = (seconds: number) => new Date(Date.parse('2026-12-26T12:00:00Z') + seconds * 1000).toISOString();
  const game = { extensionId: 'a', durationSeconds: 0 };
  const first = { ...game, startedAt: at(0), source: 'sdk' as const };
  const second = { ...game, startedAt: at(100), source: 'sdk' as const };
  const rows = [
    second,
    first,
    { ...game, startedAt: at(-1), durationSeconds: 30, source: 'host' as const },
    { ...game, startedAt: at(50), durationSeconds: 20, source: 'host' as const },
    { ...game, startedAt: at(98), durationSeconds: 7, source: 'host' as const },
    { ...game, extensionId: 'b', startedAt: at(10), durationSeconds: 99, source: 'host' as const },
  ];
  assert.equal(playedSeconds(first, rows), 50);
  assert.equal(playedSeconds(second, rows), 7);
  // Visits from versions without host segments keep what was recorded.
  assert.equal(playedSeconds({ ...first, durationSeconds: 12 }, [first]), 12);
});
