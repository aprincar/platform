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
