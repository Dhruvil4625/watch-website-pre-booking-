"use client";

import type { StagePhase } from "@/config/scenes";

interface StaticGujaratBackdropProps {
  phase: StagePhase;
  fallbackReason?: "webgl-unavailable" | "texture-error";
  expectedPath?: string;
}

/**
 * Branded full-viewport fallback used when WebGL is unavailable/lost
 * or when the panorama texture fails to load.
 */
export function StaticGujaratBackdrop({
  phase,
  fallbackReason = "webgl-unavailable",
  expectedPath,
}: StaticGujaratBackdropProps) {
  const isQuiet =
    phase === "contact-email" ||
    phase === "contact-phone" ||
    phase === "contact-city" ||
    phase === "privacy";

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 overflow-hidden bg-[#0e1320]"
      data-testid="static-gujarat-backdrop"
      data-fallback-reason={fallbackReason}
    >
      <div
        className="absolute inset-0"
        style={{
          background: isQuiet
            ? "linear-gradient(180deg, #0b0e18 0%, #141a2b 58%, #202534 100%)"
            : "linear-gradient(180deg, #0b0e18 0%, #161d31 52%, #2c2d38 78%, #161924 100%)",
        }}
      />

      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full opacity-80"
      >
        <line
          x1="0"
          y1="430"
          x2="1440"
          y2="430"
          stroke="rgba(244, 241, 234, 0.28)"
          strokeWidth="1.5"
        />
        <rect
          x="0"
          y="431"
          width="1440"
          height="140"
          fill="rgba(220, 212, 198, 0.06)"
        />
        <polygon points="0,900 0,320 260,320 340,460 1100,460 1180,320 1440,320 1440,900" fill="#1b2133" />
        <polygon points="110,900 180,500 1260,500 1330,900" fill="#24293b" />
        <polygon points="260,900 320,580 1120,580 1180,900" fill="#2f3241" />
        <polygon points="410,900 460,650 980,650 1030,900" fill="#3a3842" />
        <line x1="180" y1="500" x2="1260" y2="500" stroke="rgba(199, 166, 123, 0.36)" strokeWidth="1.2" />
        <line x1="320" y1="580" x2="1120" y2="580" stroke="rgba(199, 166, 123, 0.3)" strokeWidth="1.2" />
        <line x1="460" y1="650" x2="980" y2="650" stroke="rgba(199, 166, 123, 0.25)" strokeWidth="1.2" />
      </svg>

      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 48%, rgba(11,14,24,0.4) 0%, rgba(11,14,24,0.72) 100%)",
        }}
      />

      {fallbackReason === "texture-error" && expectedPath ? (
        <p className="absolute bottom-14 left-5 font-mono text-[11px] text-[#c7a67b] opacity-80 sm:left-8">
          Panorama not found at {expectedPath}
        </p>
      ) : null}
    </div>
  );
}
