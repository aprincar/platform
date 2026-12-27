import Dexie from 'dexie';
import type { EvidenceEvent } from '../../extension-contracts/src/types.ts';
import type { AprincarDatabase } from './index.ts';

// Read a consistent snapshot in bounded getAll requests. An offset cursor
// rescans the beginning of the profile for every page.
export function visitProfileEvidence(
  db: AprincarDatabase,
  profileId: string,
  consume: (rows: readonly EvidenceEvent[]) => void,
) {
  return db.transaction('r', db.evidence, async () => {
    let after: string | number = Dexie.minKey;
    const pageSize = 512;
    for (;;) {
      const rows: EvidenceEvent[] = await db.evidence
        .where('[profileId+id]')
        .between([profileId, after], [profileId, Dexie.maxKey], false, false)
        .limit(pageSize)
        .toArray();
      consume(rows);
      if (rows.length < pageSize) break;
      after = rows[rows.length - 1]!.id;
    }
  });
}

export const HISTORY_PAGE_SIZE = 10;
type Anchor = Pick<EvidenceEvent, 'occurredAt' | 'id'>;
export type HistoryRequest =
  | {
      total: number;
      page: number;
      direction: 'older' | 'newer';
      anchor: Anchor;
    }
  | { direction: 'last' };

export function readSkillHistory(
  db: AprincarDatabase,
  profileId: string,
  skillId: string,
  request?: HistoryRequest,
) {
  return db.transaction('r', db.evidence, async () => {
    const prefix = [profileId, skillId];
    // Counting by trust alone would omit legacy events with no trust field.
    const [all, excluded] = await Promise.all([
      db.evidence.where('[profileId+skillId]').equals(prefix).count(),
      db.evidence
        .where('[profileId+skillId+trust]')
        .equals([...prefix, 'experimental'])
        .count(),
    ]);
    const total = all - excluded;
    const pages = Math.ceil(total / HISTORY_PAGE_SIZE);
    // Concurrent appends change the window. Restart at the newest page.
    const cursor = request?.direction === 'last' || request?.total === total ? request : undefined;
    const last = cursor?.direction === 'last';
    const forward = last || cursor?.direction === 'newer';
    const anchor = cursor && 'anchor' in cursor ? cursor.anchor : null;
    const limit = last ? total % HISTORY_PAGE_SIZE || HISTORY_PAGE_SIZE : HISTORY_PAGE_SIZE;
    const read = (lower: unknown[], upper: unknown[], descending: boolean, n: number) => {
      const query = db.evidence
        .where('[profileId+skillId+occurredAt+id]')
        .between(lower, upper, false, false);
      return (descending ? query.reverse() : query)
        .filter((row) => row.trust !== 'experimental')
        .limit(n)
        .toArray();
    };
    // The original stable sort used timestamp descending and primary key
    // ascending. A reversed compound cursor also reverses IDs. Read the two
    // partial timestamp groups in the correct direction instead of dropping
    // or reordering events when a tie spans multiple pages.
    const sameTime = (time: string, n: number, after?: string) =>
      read(
        [...prefix, time, !forward && after !== undefined ? after : Dexie.minKey],
        [...prefix, time, forward && after !== undefined ? after : Dexie.maxKey],
        forward,
        n,
      );
    const rows = anchor ? await sameTime(anchor.occurredAt, limit, anchor.id) : [];
    const remaining = limit - rows.length;
    if (remaining > 0) {
      const other = await read(
        [...prefix, forward && anchor ? anchor.occurredAt : Dexie.minKey, Dexie.maxKey],
        [...prefix, !forward && anchor ? anchor.occurredAt : Dexie.maxKey, Dexie.minKey],
        !forward,
        remaining + 1,
      );
      const beyond = other[remaining];
      if (beyond && beyond.occurredAt === other[remaining - 1]?.occurredAt) {
        const beforeTie = other.findIndex((row) => row.occurredAt === beyond.occurredAt);
        rows.push(
          ...other.slice(0, beforeTie),
          ...(await sameTime(beyond.occurredAt, remaining - beforeTie)),
        );
      } else rows.push(...other.slice(0, remaining));
    }
    const evidence = rows.sort(
      (a, b) => b.occurredAt.localeCompare(a.occurredAt) || indexedDB.cmp(a.id, b.id),
    );
    const page = last ? pages : (cursor?.page ?? 1);
    const at = (row: EvidenceEvent) => ({ occurredAt: row.occurredAt, id: row.id });
    const previous: HistoryRequest | undefined =
      page > 1 && evidence.length
        ? { total, page: page - 1, direction: 'newer', anchor: at(evidence[0]!) }
        : undefined;
    const next: HistoryRequest | undefined =
      page < pages && evidence.length
        ? { total, page: page + 1, direction: 'older', anchor: at(evidence[evidence.length - 1]!) }
        : undefined;
    return { evidence, total, pages, page, previous, next };
  });
}
