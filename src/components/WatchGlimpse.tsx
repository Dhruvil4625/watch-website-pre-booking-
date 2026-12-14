"use client";

import { motion } from "motion/react";
import { useState } from "react";
import type { WatchGlimpseEntry } from "@/config/glimpses";
import { GTC_EASE } from "@/lib/motion";

interface WatchGlimpseProps {
  glimpse: WatchGlimpseEntry;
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
  revealed,
  reducedMotion,
}: WatchGlimpseProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const isMissing = failedSrc === glimpse.src;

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
        <div className="flex min-h-[168px] w-full flex-col items-center justify-center rounded-xl border border-dashed border-[rgba(199,166,123,0.35)] bg-[rgba(11,14,24,0.52)] px-5 py-6 text-center backdrop-blur-sm sm:min-h-[240px]">
          <span className="font-mono text-xs text-[#c7a67b]">
            Approved glimpse slot {glimpse.order} of 3
          </span>
          <span className="mt-2 font-mono text-[11px] text-[#c2beb6]">
            Missing asset: public{glimpse.src}
          </span>
          <span className="mt-1 max-w-xs text-xs text-[#8b8d9c]">
            Add your founder-approved partial image here (complete watch remains unrevealed).
          </span>
        </div>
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
