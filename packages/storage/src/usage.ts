export interface UsageSession {
  startedAt: string;
  durationSeconds?: number;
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
  return sessions.reduce((sum, session) => {
    const from = Date.parse(session.startedAt);
    const duration = session.durationSeconds ?? 0;
    if (!Number.isFinite(from) || !Number.isFinite(duration) || duration <= 0) return sum;
    const to = from + duration * 1000;
    return sum + Math.max(0, Math.min(to, end.getTime()) - Math.max(from, start.getTime())) / 1000;
  }, 0);
}
