"use client";

import { Activity, Pause } from "lucide-react";

interface ReducedMotionToggleProps {
  reducedMotion: boolean;
  isOsDefault?: boolean;
  onToggle: () => void;
}

export function ReducedMotionToggle({
  reducedMotion,
  isOsDefault = false,
  onToggle,
}: ReducedMotionToggleProps) {
  const label = reducedMotion
    ? isOsDefault
      ? "Motion: Reduced (OS)"
      : "Motion: Reduced"
    : "Motion: Full";

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={reducedMotion}
      title={
        reducedMotion && isOsDefault
          ? "System prefers reduced motion. Click to enable Full motion."
          : reducedMotion
            ? "Motion is reduced. Click to enable Full motion."
            : "Full motion active. Click to reduce motion."
      }
      aria-label={
        reducedMotion
          ? "Active mode: Motion reduced. Click to enable full motion."
          : "Active mode: Full motion. Click to reduce motion."
      }
      className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[rgba(244,241,234,0.16)] bg-[rgba(17,21,35,0.72)] px-3 py-2 text-xs text-[#f4f1ea] backdrop-blur-sm transition-colors hover:border-[rgba(199,166,123,0.45)]"
    >
      {reducedMotion ? (
        <Pause className="h-3.5 w-3.5 shrink-0 text-[#c7a67b]" strokeWidth={1.5} aria-hidden="true" />
      ) : (
        <Activity className="h-3.5 w-3.5 shrink-0 text-[#c7a67b]" strokeWidth={1.5} aria-hidden="true" />
      )}
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
