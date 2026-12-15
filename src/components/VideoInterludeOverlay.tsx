"use client";

import { FastForward } from "lucide-react";
import { motion } from "motion/react";
import type { VideoInterludeConfig } from "@/config/scenes";
import { GTC_EASE } from "@/lib/motion";

interface VideoInterludeOverlayProps {
  interlude: VideoInterludeConfig;
  visitorName: string;
  reducedMotion: boolean;
  onSkip: () => void;
}

export function VideoInterludeOverlay({
  interlude,
  visitorName,
  reducedMotion,
  onSkip,
}: VideoInterludeOverlayProps) {
  const safeName = visitorName || "Guest";
  const eyebrowText = interlude.eyebrow.replace("{name}", safeName);
  const primaryText = interlude.headlinePrimary.replace("{name}", safeName);
  const accentText = interlude.headlineAccent.replace("{name}", safeName);

  return (
    <section
      key={interlude.id}
      aria-live="polite"
      className="w-full space-y-6 py-4"
    >
      <p className="font-mono text-xs uppercase tracking-[0.22em] text-[#edd1a1]">
        {eyebrowText}
      </p>

      <h1 className="font-display text-4xl font-medium leading-[1.03] tracking-tight text-[#f4f1ea] drop-shadow-[0_4px_24px_rgba(6,8,15,0.92)] sm:text-5xl lg:text-6xl">
        <span className="arrival-wrap block">
          <span className={reducedMotion ? "block" : "arrival-zoom-out block"}>
            {primaryText}
          </span>
        </span>
        <span className="arrival-wrap mt-1 block">
          <em
            className={
              reducedMotion
                ? "block font-normal italic text-[#f1d0a0]"
                : "arrival-zoom-out-delayed block font-normal italic text-[#f1d0a0]"
            }
          >
            {accentText}
          </em>
        </span>
      </h1>

      <motion.p
        initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{
          duration: reducedMotion ? 0 : 0.5,
          delay: reducedMotion ? 0 : 0.35,
          ease: GTC_EASE,
        }}
        className="max-w-md text-sm leading-relaxed text-[#e2ded6] drop-shadow-[0_2px_12px_rgba(6,8,15,0.9)] sm:text-base"
      >
        {interlude.subheadline}
      </motion.p>

      {/* Loop transition progress bar + stationary Skip control */}
      <div className="flex flex-wrap items-center gap-4 pt-2">
        <div
          aria-hidden="true"
          className="h-px w-32 overflow-hidden rounded-full bg-[rgba(244,241,234,0.18)]"
        >
          <motion.div
            className="h-full origin-left bg-[#edd1a1]"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{
              duration: reducedMotion ? 0.2 : interlude.durationMs / 1000,
              ease: "linear",
            }}
          />
        </div>

        <button
          type="button"
          onClick={onSkip}
          data-testid="skip-video-button"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[rgba(237,209,161,0.42)] bg-[rgba(11,14,24,0.72)] px-4 py-2 text-xs font-medium text-[#f4f1ea] backdrop-blur-sm transition-colors hover:border-[#edd1a1] hover:bg-[rgba(17,21,35,0.92)]"
        >
          <span>Skip</span>
          <FastForward className="h-3.5 w-3.5 text-[#edd1a1]" strokeWidth={1.6} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
