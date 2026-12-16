"use client";

/**
 * Web Audio cue manager for GTC synchronized title sequences.
 * - Preloads the MP3 silently before playback without creating audio noise on mount.
 * - Unlocks AudioContext strictly inside an explicit visitor gesture ("Enter with sound").
 * - Drives visual animation timing from `AudioContext.currentTime - scheduledStart`
 *   when audio is enabled and falls back cleanly to a monotonic clock when muted or offline.
 */

const rawAudioCache = new Map<string, ArrayBuffer>();
const pendingFetchCache = new Map<string, Promise<ArrayBuffer | null>>();

let sharedAudioContext: AudioContext | null = null;

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const win = window as Window & { webkitAudioContext?: typeof AudioContext };
  return window.AudioContext || win.webkitAudioContext || null;
}

export function preloadTitleAudio(url: string): Promise<ArrayBuffer | null> {
  if (typeof window === "undefined" || !url) return Promise.resolve(null);
  const existing = rawAudioCache.get(url);
  if (existing) return Promise.resolve(existing);

  const inflight = pendingFetchCache.get(url);
  if (inflight) return inflight;

  const promise = fetch(url, { cache: "force-cache" })
    .then(async (res) => {
      if (!res.ok) return null;
      const buf = await res.arrayBuffer();
      rawAudioCache.set(url, buf);
      return buf;
    })
    .catch(() => null)
    .finally(() => {
      pendingFetchCache.delete(url);
    });

  pendingFetchCache.set(url, promise);
  return promise;
}

/**
 * Call directly inside the user's explicit sound-enabled gesture so Web Audio
 * unlocks reliably across desktop Safari/Chrome and iOS/Android browsers.
 */
export function unlockTitleAudioContext(): AudioContext | null {
  const Ctor = getAudioContextConstructor();
  if (!Ctor) return null;

  if (!sharedAudioContext || sharedAudioContext.state === "closed") {
    sharedAudioContext = new Ctor();
  }
  if (sharedAudioContext.state === "suspended") {
    void sharedAudioContext.resume().catch(() => {
      // Fall back cleanly to monotonic clock if resume is rejected.
    });
  }
  return sharedAudioContext;
}

export interface TitleClockController {
  getElapsedSeconds: () => number;
  setMuted: (muted: boolean) => void;
  stopAndFade: () => void;
  isUsingAudioClock: () => boolean;
}

/**
 * Starts the title cue from 0.00 s (if soundEnabled and decoding succeeds promptly)
 * and exposes a single clock driving the GSAP timeline. Never stalls or throws if
 * audio cannot load; falls back seamlessly to monotonic visual timing.
 */
export async function startSynchronizedTitleClock(params: {
  audioUrl?: string;
  soundEnabled: boolean;
  isAborted: () => boolean;
}): Promise<TitleClockController> {
  const fallbackStartMs = performance.now();
  let muted = !params.soundEnabled;
  let audioActive = false;
  let audioStartTime = 0;
  let handoffOffsetSec = 0;
  let handoffPerfMs = fallbackStartMs;

  let sourceNode: AudioBufferSourceNode | null = null;
  let gainNode: GainNode | null = null;
  let activeCtx: AudioContext | null = null;
  let stopped = false;

  if (params.soundEnabled && params.audioUrl) {
    const ctx = unlockTitleAudioContext();
    if (ctx) {
      activeCtx = ctx;
      try {
        const bufferPromise = preloadTitleAudio(params.audioUrl);
        // Never trap the visitor waiting on a slow or missing audio network request.
        const rawBuf = await Promise.race([
          bufferPromise,
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 650)),
        ]);

        if (rawBuf && !params.isAborted() && !stopped) {
          // Copy buffer before decodeAudioData detaches its input
          const decoded = await Promise.race([
            ctx.decodeAudioData(rawBuf.slice(0)),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 650)),
          ]);

          if (decoded && !params.isAborted() && !stopped && !muted) {
            if (ctx.state === "suspended") {
              await ctx.resume().catch(() => {});
            }
            gainNode = ctx.createGain();
            gainNode.gain.setValueAtTime(1, ctx.currentTime);
            gainNode.connect(ctx.destination);

            sourceNode = ctx.createBufferSource();
            sourceNode.buffer = decoded;
            sourceNode.connect(gainNode);

            const scheduledStart = ctx.currentTime + 0.03;
            sourceNode.start(scheduledStart, 0);
            audioStartTime = scheduledStart;
            audioActive = true;
          }
        }
      } catch {
        audioActive = false;
      }
    }
  }

  // If audio fell back after decode timeout, start timeline cleanly from t=0 on monotonic clock.
  if (!audioActive) {
    handoffOffsetSec = 0;
    handoffPerfMs = performance.now();
  }

  const getElapsedSeconds = () => {
    if (audioActive && activeCtx && !muted && !stopped) {
      return Math.max(0, activeCtx.currentTime - audioStartTime);
    }
    return Math.max(0, handoffOffsetSec + (performance.now() - handoffPerfMs) / 1000);
  };

  const setMuted = (nextMuted: boolean) => {
    if (muted === nextMuted || stopped) return;
    if (nextMuted) {
      // Preserve visual elapsed position seamlessly on monotonic clock when muting
      handoffOffsetSec = getElapsedSeconds();
      handoffPerfMs = performance.now();
      muted = true;
      audioActive = false;
      if (gainNode && activeCtx) {
        try {
          gainNode.gain.setTargetAtTime(0, activeCtx.currentTime, 0.025);
        } catch {
          // Ignore gain teardown edge error
        }
      }
      if (sourceNode) {
        const s = sourceNode;
        setTimeout(() => {
          try {
            s.stop();
            s.disconnect();
          } catch {
            // Already stopped
          }
        }, 90);
      }
    } else {
      // Re-enable sound state flag without starting a late cue halfway through
      muted = false;
    }
  };

  const stopAndFade = () => {
    if (stopped) return;
    stopped = true;
    audioActive = false;
    if (gainNode && activeCtx) {
      try {
        gainNode.gain.cancelScheduledValues(activeCtx.currentTime);
        gainNode.gain.setTargetAtTime(0, activeCtx.currentTime, 0.025);
      } catch {
        // Ignore teardown error
      }
    }
    if (sourceNode) {
      const s = sourceNode;
      setTimeout(() => {
        try {
          s.stop();
          s.disconnect();
        } catch {
          // Ignore already stopped source
        }
      }, 95);
    }
  };

  return {
    getElapsedSeconds,
    setMuted,
    stopAndFade,
    isUsingAudioClock: () => audioActive && !muted,
  };
}
