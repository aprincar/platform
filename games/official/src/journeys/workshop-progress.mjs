const KEY = 'workshop-progress:v1';

// Remembers which situations were solved, per profile. Answers are never stored.
export function createWorkshopProgress(sdk, knownIds) {
  const known = new Set(knownIds);
  const solved = new Set();
  let pending = false;
  let queue = Promise.resolve();

  // Merges what is stored, so another open tab is not undone. False means that
  // the store could not be read or belongs to a newer version: leave it alone.
  async function merge() {
    const value = await sdk.storage.get(KEY);
    if (value?.demo === true || value?.version > 1) return null;
    const stored = Array.isArray(value?.solved) ? value.solved.filter((id) => known.has(id)) : [];
    for (const id of stored) solved.add(id);
    return new Set(stored);
  }
  const serial = (task) => {
    const done = queue.then(task).catch(() => false);
    queue = done;
    return done;
  };

  return {
    has: (id) => solved.has(id),
    add(id) {
      if (solved.has(id)) return;
      solved.add(id);
      pending = true;
    },
    /** True once the stored marks are known. */
    load: () => serial(async () => (await merge()) !== null),
    /** True when there is nothing left to save. */
    flush: () =>
      serial(async () => {
        if (!pending) return true;
        const stored = await merge();
        if (!stored) return false;
        const value = { version: 1, solved: [...solved] };
        if (value.solved.length > stored.size) {
          const reply = await sdk.storage.set(KEY, value);
          if (reply?.saved !== true) return false;
        }
        // A mark added while this was being written still has to be saved.
        pending = solved.size > value.solved.length;
        return !pending;
      }),
  };
}
