"use client";

import { useEffect, useState } from "react";
import { getGlimpseForStage } from "@/config/glimpses";
import { PANORAMA_YAW } from "@/config/scenes";
import type { SceneId } from "@/types/reservation";

const FADE_OUT = 160;
const REVEAL = 470;
const FADE_IN = 220;
const DURATION = FADE_OUT + REVEAL + FADE_IN;

function dissolve(fraction: number) {
  const t = Math.max(0, Math.min(1, fraction));
  return t * t * (3 - 2 * t);
}

// One clock drives both layers. The draft commits the destination immediately,
// so skipping, reloading or switching motion modes always lands on that step.
export function useJourneyTransition(destination: SceneId, reduced: boolean) {
  const [from, setFrom] = useState<SceneId | null>(null);
  const [elapsed, setElapsed] = useState(0);

  function begin() {
    if (reduced) return;
    setElapsed(0);
    setFrom(destination);
  }

  function skip() {
    setFrom(null);
  }

  useEffect(() => {
    if (!from) return;
    const start = performance.now();
    let frame: number;
    function tick(now: number) {
      if (reduced || now - start >= DURATION) {
        setFrom(null);
        return;
      }
      setElapsed(now - start);
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [from, reduced]);

  const active = from !== null && !reduced;
  const leaving = active && elapsed < FADE_OUT;
  const scene = leaving ? from : destination;
  const reveal = dissolve((elapsed - FADE_OUT) / REVEAL);
  const outgoing = 1 - dissolve(elapsed / FADE_OUT);
  const incoming = dissolve((elapsed - FADE_OUT - REVEAL) / FADE_IN);
  const glimpse = getGlimpseForStage(scene);
  const previous = from && getGlimpseForStage(from);
  const next = getGlimpseForStage(destination);
  const sameImage = previous?.asset && previous.asset.src === next?.asset?.src;
  const sameSlot = previous?.slot === next?.slot;

  return {
    begin,
    skip,
    active,
    scene,
    glimpse,
    questionOpacity: !active ? 1 : leaving ? outgoing : incoming,
    glimpseOpacity: !active || sameSlot || sameImage ? 1 : leaving ? outgoing : reveal,
    yaw: active
      ? PANORAMA_YAW[from] + (PANORAMA_YAW[destination] - PANORAMA_YAW[from]) * reveal
      : PANORAMA_YAW[destination],
  };
}
