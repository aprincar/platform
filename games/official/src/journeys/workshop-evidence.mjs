// Records only what the deterministic verifier decided. Unchecked input, open
// explanations and a second solution of the same situation are never evidence.
export function createWorkshopEvidence(sdk, newId = () => crypto.randomUUID()) {
  let session;
  let queue = Promise.resolve();
  const solved = new Set();
  const start = () => {
    session ??= Promise.resolve()
      .then(() => sdk.session.start({ mode: 'workshop' }))
      .then((result) => result?.demo !== true)
      .catch(() => { session = undefined; return false; });
    return session;
  };

  async function deliver(item) {
    if (!(await start())) return false;
    try {
      // Without receipts a retry could count the same attempt twice.
      const capability = await sdk.capability.request('evidence.idempotent-v1');
      if (capability?.supported !== true || capability.version !== 1) return false;
      const response = await sdk.evidence.submit(item.payload, item.requestId);
      return response?.accepted === true;
    } catch {
      return false;
    }
  }

  return {
    start,
    isSolved: (taskId) => solved.has(taskId),
    /** Returns a request to send, or null when this outcome is not evidence. */
    prepare({ taskId, skillId, outcome, attempts, helped }) {
      if (outcome !== true && outcome !== false) return null;
      if (solved.has(taskId)) return null;
      if (outcome) solved.add(taskId);
      const independent = attempts === 1 && !helped;
      return {
        requestId: newId(),
        payload: {
          skillId,
          result: outcome ? 'success' : 'failure',
          independent,
          assistance: independent ? 'none' : 'hint',
          difficulty: 0.5,
          confidence: 0.65,
          attempts: Math.min(attempts, 120),
          metadata: { target: taskId },
        },
      };
    },
    /** Serial, so the host receives attempts in order. Resending keeps the ID and payload. */
    send(item) {
      const sent = queue.then(() => deliver(item));
      queue = sent;
      return sent;
    },
    async finish() {
      if (!session) return;
      await session;
      try { await sdk.session.complete({}); } catch { /* the host also closes it */ }
    },
  };
}
