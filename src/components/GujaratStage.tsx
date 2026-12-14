"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { GTC_CONFIG } from "@/config/gtc";
import { LANDSCAPES, landscapeUrl, type StagePhase } from "@/config/scenes";
import { animateLights } from "@/lib/landscape-lights";
import type { SceneId } from "@/types/reservation";

interface GujaratStageProps {
  phase: StagePhase;
  isInputFocused: boolean;
  reducedMotion: boolean;
}

function Landscape({ scene, paused, reduced }: {
  scene: SceneId;
  paused: boolean;
  reduced: boolean;
}) {
  const photo = useRef<HTMLImageElement>(null);
  const lights = useRef<HTMLCanvasElement>(null);
  const { focus, waterline } = LANDSCAPES[scene];

  useEffect(() => {
    const image = photo.current;
    const canvas = lights.current;
    if (paused || reduced || !image || !canvas) return;
    let stop: (() => void) | undefined;
    function start() {
      if (image && canvas && image.naturalWidth) {
        stop = animateLights(canvas, image, focus / 100, waterline);
      }
    }
    if (image.complete) start();
    else image.addEventListener("load", start);
    return () => {
      image.removeEventListener("load", start);
      stop?.();
    };
  }, [focus, paused, reduced, waterline]);

  return (
    <div className="landscape" data-landscape={scene}>
      <Image
        ref={photo}
        src={landscapeUrl(scene)}
        alt=""
        fill
        unoptimized
        loading="eager"
        fetchPriority="high"
        style={{ objectFit: "cover", objectPosition: `${focus}% 50%` }}
        onError={event => {
          const img = event.currentTarget;
          if (img.getAttribute("src") !== GTC_CONFIG.panorama.url) {
            img.src = GTC_CONFIG.panorama.url;
          }
        }}
      />
      {!reduced && <canvas ref={lights} />}
    </div>
  );
}

export function GujaratStage({ phase, isInputFocused, reducedMotion }: GujaratStageProps) {
  const scene = phase === "entering" ? "name" : phase;
  const [layers, setLayers] = useState<SceneId[]>([scene]);
  const current = layers[layers.length - 1];

  // Hold the last frame during a slow download. Back, Skip and Edit invalidate
  // any pending decode so a late image cannot replace the user's next choice.
  useEffect(() => {
    if (scene === current) return;
    let cancelled = false;
    const image = new window.Image();
    image.src = landscapeUrl(scene);
    function reveal() {
      if (!cancelled) setLayers(reducedMotion ? [scene] : [current, scene]);
    }
    image.decode().then(reveal, reveal);
    return () => { cancelled = true; };
  }, [scene, current, reducedMotion]);

  useEffect(() => {
    const next = GTC_CONFIG.sceneOrder[GTC_CONFIG.sceneOrder.indexOf(current) + 1];
    if (!next) return;
    const image = new window.Image();
    image.fetchPriority = "low";
    image.src = landscapeUrl(next);
  }, [current]);

  return (
    <div
      className="gujarat-stage"
      data-motion={reducedMotion ? "reduced" : "full"}
      data-scene={current}
      aria-hidden="true"
      onAnimationEnd={event => {
        if (event.animationName === "arrive") setLayers([current]);
      }}
    >
      <div className="landscape-view">
        {layers.map(id => (
          <Landscape key={id} scene={id} paused={isInputFocused || current !== id}
            reduced={reducedMotion} />
        ))}
      </div>
      <div className="landscape-light" />
    </div>
  );
}
