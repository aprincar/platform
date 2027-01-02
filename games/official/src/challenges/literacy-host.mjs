// The same SDK bridge used by the 14 official games, with a deliberately
// non-assessing draft policy. No storage, rewards or evidence requests.
export function createLiteracyHost(sdk) {
  let state = 'idle';
  let pending;
  return {
    get state() { return state; },
    start(mode) {
      if (state === 'started' || state === 'starting') return pending;
      if (state !== 'idle') return Promise.resolve(false);
      state = 'starting';
      pending = Promise.resolve().then(() => sdk.session.start({ mode })).then(
        result => {
          if (state !== 'starting') return false;
          state = 'started';
          return result?.demo !== true;
        },
        () => {
          if (state === 'starting') state = 'idle';
          return false;
        },
      );
      return pending;
    },
    async finish() {
      if (state === 'idle' || state === 'finished' || state === 'finishing') return false;
      state = 'finishing';
      // An exit while the start is in flight must not leave an open session.
      await pending;
      try {
        await sdk.session.abandon({ reason: 'draft-preview-exit' });
        return true;
      } catch {
        return false;
      } finally {
        state = 'finished';
      }
    },
  };
}
