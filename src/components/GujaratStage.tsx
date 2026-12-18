"use client";

import { AnimatePresence, motion } from "motion/react";
import { type CSSProperties, useEffect, useRef, useSyncExternalStore } from "react";
import { films } from "@/config/scenes";
import type { SceneId } from "@/types/reservation";

interface StageProps {
  scene: SceneId;
  film: keyof typeof films;
  reducedMotion: boolean;
  paused: boolean;
}

type Connection = EventTarget & { saveData?: boolean; effectiveType?: string };
function connection() {
  return (navigator as Navigator & { connection?: Connection }).connection;
}
function canStream() {
  const network = connection();
  return !network?.saveData && !network?.effectiveType?.includes("2g");
}
function subscribe(change: () => void) {
  const network = connection();
  network?.addEventListener?.("change", change);
  return () => network?.removeEventListener?.("change", change);
}

function Film({ film, paused }: Pick<StageProps, "film" | "paused">) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const update = () => {
      if (paused || document.hidden) video.pause();
      else void video.play().catch(() => { /* Poster stays visible if autoplay is blocked. */ });
    };
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      video.pause();
      document.removeEventListener("visibilitychange", update);
    };
  }, [paused]);

  return (
    <video ref={ref} muted playsInline loop preload="none" style={{ opacity: 0 }}
      onPlaying={e => { e.currentTarget.style.opacity = "1"; }}
      onError={e => {
        // React also forwards errors from individual <source> candidates. Chrome
        // can skip the portrait file and still play the desktop loop normally.
        if (e.target === e.currentTarget) e.currentTarget.style.opacity = "0";
      }}>
      <source media="(max-width: 1023px) and (orientation: portrait)" src={`/videos/mobile/${film}.mp4`} type="video/mp4" />
      <source src={films[film]} type="video/mp4" />
    </video>
  );
}

export function GujaratStage({ film, scene, paused, reducedMotion }: StageProps) {
  const stream = useSyncExternalStore(subscribe, canStream, () => false);
  return (
    <div className="gujarat-stage" aria-hidden="true" data-scene={scene} data-motion={reducedMotion ? "reduced" : "full"}>
      <div className="landscape-view">
        <AnimatePresence initial={false}>
          <motion.div className="landscape" key={film}
            style={{
              "--wide-poster": `url(/videos/posters/${film}.webp)`,
              "--portrait-poster": `url(/videos/mobile/${film}.webp)`,
            } as CSSProperties}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.65, ease: "easeOut" }}>
            {stream && !reducedMotion && <Film film={film} paused={paused} />}
          </motion.div>
        </AnimatePresence>
        {!reducedMotion && <div className="landscape-light" />}
      </div>
    </div>
  );
}
