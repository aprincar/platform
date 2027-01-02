/** Bound retained messages while processing each operation in order. */
export function createMessageQueue(limit: number) {
  let pending = 0;
  let tail: Promise<void> = Promise.resolve();
  return {
    enqueue(operation: () => Promise<void>): boolean {
      if (pending >= limit) return false;
      pending += 1;
      tail = tail
        .then(operation)
        .catch(() => undefined)
        .finally(() => {
          pending -= 1;
        });
      return true;
    },
    drain(): Promise<void> {
      return tail;
    },
  };
}
