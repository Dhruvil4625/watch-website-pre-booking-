"use client";

import { motion } from "motion/react";
import { GTC_EASE } from "@/lib/motion";

interface ProgressIndicatorProps {
  currentStep: number;
  totalSteps: number;
  reducedMotion: boolean;
}

/**
 * 11 original Patola-inspired stepped geometric facets that illuminate
 * sequentially as each question is completed.
 */
const PATOLA_SEGMENTS = [
  "M13 2 L17 6 L13 10 L9 6 Z",
  "M13 16 L17 20 L13 24 L9 20 Z",
  "M2 13 L6 9 L10 13 L6 17 Z",
  "M16 13 L20 9 L24 13 L20 17 Z",
  "M6 6 L9 6 L6 9 Z",
  "M20 6 L17 6 L20 9 Z",
  "M6 20 L9 20 L6 17 Z",
  "M20 20 L17 20 L20 17 Z",
  "M13 8 L18 13 L13 18 L8 13 Z",
  "M13 10.5 L15.5 13 L13 15.5 L10.5 13 Z",
  "M13 12 L14 13 L13 14 L12 13 Z",
] as const;

export function ProgressIndicator({
  currentStep,
  totalSteps,
  reducedMotion,
}: ProgressIndicatorProps) {
  const clamped = Math.max(0, Math.min(currentStep, totalSteps));
  const ratio = totalSteps > 0 ? clamped / totalSteps : 0;
  const activeSegments = Math.round(ratio * PATOLA_SEGMENTS.length);
  const formattedCurrent = String(clamped).padStart(2, "0");
  const formattedTotal = String(totalSteps).padStart(2, "0");

  return (
    <div
      className="flex items-center gap-3"
      role="progressbar"
      aria-label="Reservation progress"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={totalSteps}
    >
      {/* Patola-inspired progressive lattice */}
      <svg
        viewBox="0 0 26 26"
        className="h-6 w-6 shrink-0"
        aria-hidden="true"
      >
        {PATOLA_SEGMENTS.map((d, index) => {
          const active = index < activeSegments;
          return (
            <path
              key={d}
              d={d}
              fill={active ? "rgba(199, 166, 123, 0.28)" : "none"}
              stroke={active ? "#c7a67b" : "rgba(244, 241, 234, 0.2)"}
              strokeWidth="1"
              strokeLinejoin="round"
            />
          );
        })}
      </svg>

      <span className="font-mono text-xs tabular-nums text-[#c2beb6]">
        {formattedCurrent} / {formattedTotal}
      </span>

      <div className="hidden h-px w-20 overflow-hidden bg-[rgba(244,241,234,0.14)] sm:block sm:w-24">
        <motion.div
          className="h-full origin-left bg-[#c7a67b]"
          initial={false}
          animate={{ scaleX: ratio }}
          transition={
            reducedMotion
              ? { duration: 0.12, ease: "linear" }
              : { duration: 0.45, ease: GTC_EASE }
          }
        />
      </div>
    </div>
  );
}
