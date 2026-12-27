export interface UsageSession {
  startedAt: string;
  durationSeconds?: number;
  source?: 'host' | 'sdk';
}

export function localDay(date = new Date()): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

// Count the recorded portion of a session that overlaps the local calendar day.
// Do not treat abandoned or uncheckpointed sessions as indefinitely running.
export function sumUsageSecondsForDay(sessions: UsageSession[], day: string): number {
  const start = new Date(`${day}T00:00:00`);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  if (!Number.isFinite(start.getTime())) return 0;
  const intervals: Array<[number, number]> = [];
  for (const session of sessions) {
    // SDK sessions describe learning events. Host segments own screen time.
    if (session.source === 'sdk') continue;
    const from = Date.parse(session.startedAt);
    const duration = session.durationSeconds ?? 0;
    if (!Number.isFinite(from) || !Number.isFinite(duration) || duration <= 0) continue;
    const to = from + duration * 1000;
    const left = Math.max(from, start.getTime());
    const right = Math.min(to, end.getTime());
    if (right > left) intervals.push([left, right]);
  }
  intervals.sort((a, b) => a[0] - b[0]);
  let total = 0;
  let coveredUntil = start.getTime();
  for (const [left, right] of intervals) {
    total += Math.max(0, right - Math.max(left, coveredUntil));
    coveredUntil = Math.max(coveredUntil, right);
  }
  return total / 1000;
}

// The wall clock may change while a game is open. A monotonic clock lets the
// host detect a large discontinuity without treating normal elapsed time or a
// local midnight as an adjustment. Across restarts only rollback is detectable.
export const USAGE_CLOCK_TOLERANCE_MS = 120_000;
export interface UsageClockState {
  lastWall: number;
  issue?: { detectedAt: number; previousWall: number };
}
export interface ClockSample {
  wall: number;
  monotonic: number;
}
export function usageClockDiscontinuity(previous: ClockSample, next: ClockSample): boolean {
  if (![previous.wall, previous.monotonic, next.wall, next.monotonic].every(Number.isFinite)) return true;
  const elapsed = next.monotonic - previous.monotonic;
  const dayChanged = localDay(new Date(previous.wall)) !== localDay(new Date(next.wall));
  const tolerance = dayChanged ? 2_000 : USAGE_CLOCK_TOLERANCE_MS;
  return elapsed < 0 || Math.abs(next.wall - previous.wall - elapsed) > tolerance;
}
export function usageClockRollback(lastWall: number, now: number): boolean {
  if (!Number.isFinite(lastWall) || !Number.isFinite(now) || now >= lastWall) return false;
  const previousDay = localDay(new Date(lastWall));
  const currentDay = localDay(new Date(now));
  return currentDay !== previousDay || now < lastWall - USAGE_CLOCK_TOLERANCE_MS;
}
