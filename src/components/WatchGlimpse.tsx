"use client";

import { motion } from "motion/react";
import { useState } from "react";
import type { WatchGlimpseEntry } from "@/config/glimpses";
import { GTC_EASE } from "@/lib/motion";

interface WatchGlimpseProps {
  glimpse: WatchGlimpseEntry;
  available: boolean;
  revealed: boolean;
  reducedMotion: boolean;
}

/**
 * Displays a founder-approved partial watch PNG/JPG using an ordinary <img> element.
 * Preserves exact aspect ratio, colours, and approved crop with no 3D rotation or recolouring.
 * When the asset file is not yet present on disk, renders a neutral development slot.
 */
export function WatchGlimpse({
  glimpse,
  available,
  revealed,
  reducedMotion,
}: WatchGlimpseProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const isMissing = !available || failedSrc === glimpse.src;

  return (
    <motion.figure
      key={glimpse.id}
      data-testid="watch-glimpse"
      data-glimpse-id={glimpse.id}
      data-glimpse-src={glimpse.src}
      data-glimpse-status={isMissing ? "missing" : "ready"}
      initial={
        reducedMotion
          ? { opacity: 0 }
          : { opacity: 0, y: 10, scale: 0.985 }
      }
      animate={
        revealed
          ? { opacity: 1, y: 0, scale: 1 }
          : { opacity: 0, y: 0, scale: 1 }
      }
      transition={{
        duration: reducedMotion ? 0.18 : 0.6,
        ease: GTC_EASE,
      }}
      className="relative flex w-full items-center justify-center overflow-hidden rounded-xl"
    >
      {isMissing ? (
        <span className="rounded-full border border-white/15 bg-black/50 px-4 py-2 font-mono text-xs text-[#f3dcba] backdrop-blur-sm">
          Detail 0{glimpse.order} · Image pending
        </span>
      ) : (
        <div className="relative flex max-h-[260px] w-full items-center justify-center overflow-hidden rounded-xl sm:max-h-[340px]">
          {/* Ordinary <img> preserving exact aspect ratio, colours, and approved crop */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={glimpse.src}
            alt={glimpse.alt}
            onError={() => setFailedSrc(glimpse.src)}
            className="max-h-[260px] w-auto max-w-full rounded-xl object-contain sm:max-h-[340px]"
          />
        </div>
      )}
    </motion.figure>
  );
}
