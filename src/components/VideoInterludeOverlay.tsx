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
  const primaryText = interlude.headlinePrimary.replace("{name}", safeName);
  const accentText = interlude.headlineAccent.replace("{name}", safeName);

  return (
    <motion.section
      key={interlude.id}
      aria-live="polite"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reducedMotion ? 0.16 : 0.45, ease: GTC_EASE }}
      className="w-full space-y-6 py-4"
    >
      <motion.p
        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, letterSpacing: "0.32em" }}
        animate={{ opacity: 1, letterSpacing: "0.22em" }}
        transition={{ duration: reducedMotion ? 0.14 : 0.65, ease: GTC_EASE }}
        className="font-mono text-xs uppercase text-[#edd1a1]"
      >
        {interlude.eyebrow}
      </motion.p>

      <h1 className="font-display text-4xl font-medium leading-[1.03] tracking-tight text-[#f4f1ea] drop-shadow-[0_4px_24px_rgba(6,8,15,0.92)] sm:text-5xl lg:text-6xl">
        <motion.span
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reducedMotion ? 0.14 : 0.65, ease: GTC_EASE }}
          className="block"
        >
          {primaryText}
        </motion.span>
        <motion.em
          initial={
            reducedMotion
              ? { opacity: 0 }
              : { opacity: 0, y: 20, letterSpacing: "0.02em" }
          }
          animate={{ opacity: 1, y: 0, letterSpacing: "-0.02em" }}
          transition={{
            duration: reducedMotion ? 0.14 : 0.78,
            delay: reducedMotion ? 0 : 0.18,
            ease: GTC_EASE,
          }}
          className="mt-1 block font-normal italic text-[#f1d0a0]"
        >
          {accentText}
        </motion.em>
      </h1>

      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{
          duration: reducedMotion ? 0.12 : 0.55,
          delay: reducedMotion ? 0 : 0.34,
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
    </motion.section>
  );
}
