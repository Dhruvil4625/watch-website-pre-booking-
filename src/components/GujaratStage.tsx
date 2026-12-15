"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { GTC_CONFIG } from "@/config/gtc";
import {
  LANDSCAPES,
  landscapeUrl,
  resolveStageScene,
  resolveStageVideo,
  VIDEO_ASSETS,
  type StagePhase,
} from "@/config/scenes";
import { animateLights } from "@/lib/landscape-lights";
import type { SceneId } from "@/types/reservation";

interface GujaratStageProps {
  phase: StagePhase;
  freezeVideo?: boolean;
  reducedMotion: boolean;
}

interface StageLayerItem {
  key: string;
  scene: SceneId;
  videoSrc: string;
}

function StageLayer({
  item,
  paused,
  reduced,
}: {
  item: StageLayerItem;
  paused: boolean;
  reduced: boolean;
}) {
  const photo = useRef<HTMLImageElement>(null);
  const lights = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoFailed, setVideoFailed] = useState(false);

  const { focus, waterline } = LANDSCAPES[item.scene];
  const showVideo = !reduced && !videoFailed;

  // Keep video playback synchronized cleanly without unmounting on text steps sharing the same video.
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !showVideo) return;
    if (paused) {
      vid.pause();
    } else {
      const playPromise = vid.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          // Autoplay may be blocked by strict browser power policies; poster remains visible cleanly.
        });
      }
    }
  }, [paused, showVideo, item.videoSrc]);

  // Fallback ambient light shimmer only when video is disabled (reduced motion / video load failure).
  useEffect(() => {
    if (showVideo) return;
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
  }, [focus, paused, reduced, showVideo, waterline]);

  return (
    <div className="landscape" data-landscape={item.scene}>
      {/* Poster / fallback static landscape (visible immediately & if reduced-motion/video blocked) */}
      <Image
        ref={photo}
        src={landscapeUrl(item.scene)}
        alt=""
        fill
        unoptimized
        loading="eager"
        fetchPriority="high"
        style={{ objectFit: "cover", objectPosition: `${focus}% 50%` }}
        onError={(event) => {
          const img = event.currentTarget;
          if (img.getAttribute("src") !== GTC_CONFIG.panorama.url) {
            img.src = GTC_CONFIG.panorama.url;
          }
        }}
      />

      {showVideo ? (
        <video
          ref={videoRef}
          src={item.videoSrc}
          poster={landscapeUrl(item.scene)}
          muted
          loop
          playsInline
          autoPlay
          preload="auto"
          onError={() => setVideoFailed(true)}
          style={{ objectFit: "cover", objectPosition: `${focus}% 50%` }}
          className="h-full w-full"
        />
      ) : null}

      {!reduced && !showVideo ? <canvas ref={lights} /> : null}
    </div>
  );
}

export function GujaratStage({
  phase,
  freezeVideo = false,
  reducedMotion,
}: GujaratStageProps) {
  const scene = resolveStageScene(phase);
  const targetVideo = resolveStageVideo(phase);

  const [layers, setLayers] = useState<StageLayerItem[]>(() => [
    { key: targetVideo, scene, videoSrc: targetVideo },
  ]);
  const activeLayer = layers[layers.length - 1];

  useEffect(() => {
    if (activeLayer.videoSrc === targetVideo) return;
    const rafId = window.requestAnimationFrame(() => {
      const nextItem: StageLayerItem = {
        key: targetVideo,
        scene,
        videoSrc: targetVideo,
      };
      setLayers((prev) => {
        const current = prev[prev.length - 1];
        if (reducedMotion || current.videoSrc === targetVideo) {
          return [nextItem];
        }
        return [current, nextItem];
      });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [activeLayer.videoSrc, targetVideo, scene, reducedMotion]);

  // Warm the browser cache for upcoming chapter videos cleanly
  useEffect(() => {
    if (reducedMotion) return;
    const sequence: readonly string[] = [
      VIDEO_ASSETS.review,
      VIDEO_ASSETS.crown,
      VIDEO_ASSETS.bracelet,
      VIDEO_ASSETS.rotor,
    ];
    const idx = sequence.indexOf(targetVideo);
    const nextVideo = idx >= 0 ? sequence[idx + 1] : undefined;
    if (!nextVideo) return;
    const link = document.createElement("link");
    link.rel = "prefetch";
    link.as = "video";
    link.href = nextVideo;
    document.head.appendChild(link);
    return () => {
      link.remove();
    };
  }, [targetVideo, reducedMotion]);

  return (
    <div
      className="gujarat-stage"
      data-motion={reducedMotion ? "reduced" : "full"}
      data-scene={scene}
      data-video-src={targetVideo}
      aria-hidden="true"
      onAnimationEnd={(event) => {
        if (event.animationName === "arrive") {
          setLayers((prev) => [prev[prev.length - 1]]);
        }
      }}
    >
      <div className="landscape-view">
        {layers.map((item) => (
          <StageLayer
            key={item.key}
            item={item}
            paused={freezeVideo || activeLayer.key !== item.key}
            reduced={reducedMotion}
          />
        ))}
      </div>
      <div className="landscape-light" />
    </div>
  );
}
