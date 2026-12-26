// Standalone single-HTML audio player for reviewed, embedded clips.
// No speech synthesis, fetch, microphone or network fallback.
export function createPedagogicalAudio(clips, createAudio = (source) => new Audio(source), playbackTimeoutMs = 15000) {
  let muted = false;
  let active = null;
  const stop = () => {
    if (active) active.finish('cancelled');
  };
  return {
    stop,
    setMuted(value) {
      muted = Boolean(value);
      if (muted) stop();
    },
    play(clipId) {
      stop();
      if (muted) return Promise.resolve({ status: 'muted', clipId });
      const clip = Object.hasOwn(clips, clipId) ? clips[clipId] : undefined;
      if (
        clip?.status !== 'approved' ||
        clip.locale !== 'pt-BR' ||
        typeof clip.license !== 'string' ||
        !clip.license.trim() ||
        typeof clip.reviewedBy !== 'string' ||
        !clip.reviewedBy.trim() ||
        typeof clip.recordedBy !== 'string' ||
        !clip.recordedBy.trim() ||
        clip.reviewedBy.trim() === clip.recordedBy.trim() ||
        !/^[a-f0-9]{64}$/.test(clip.sha256 ?? '') ||
        typeof clip.source !== 'string' ||
        !/^data:audio\/(?:mpeg|ogg|wav|webm);base64,[A-Za-z0-9+/]+={0,2}$/.test(clip.source)
      ) {
        return Promise.resolve({ status: 'unavailable', clipId });
      }
      return new Promise((resolve) => {
        let audio;
        try {
          audio = createAudio(clip.source);
        } catch {
          resolve({ status: 'unavailable', clipId });
          return;
        }
        let settled = false;
        let timeout;
        const finish = (status) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          audio.removeEventListener('ended', ended);
          audio.removeEventListener('error', failed);
          audio.removeEventListener('abort', failed);
          if (active?.finish === finish) active = null;
          try { audio.pause(); } catch { /* Cleanup must not leave playback unresolved. */ }
          resolve({ status, clipId });
        };
        const ended = () => finish('played');
        const failed = () => finish('unavailable');
        active = { finish };
        audio.addEventListener('ended', ended);
        audio.addEventListener('error', failed);
        audio.addEventListener('abort', failed);
        timeout = setTimeout(failed, playbackTimeoutMs);
        try {
          Promise.resolve(audio.play()).catch(failed);
        } catch {
          failed();
        }
      });
    },
  };
}
