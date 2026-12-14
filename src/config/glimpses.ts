import type { SceneId } from "@/types/reservation";

export interface WatchGlimpseEntry {
  /** Stable manifest identifier (independent of customer answers). */
  id: string;
  /** Predetermined 1-based order in the journey. */
  order: number;
  /** Public URL path for the founder-approved partial PNG/JPG asset. */
  src: string;
  /** Accessible description without revealing undisclosed watch details. */
  alt: string;
  /** Journey stages where this fixed glimpse is displayed. */
  stages: readonly SceneId[];
}

/**
 * Predetermined, founder-approved watch glimpse manifest.
 *
 * IMPORTANT:
 * - Keep this manifest strictly independent of customer form answers.
 * - Supply only pre-cropped, approved partial PNG/JPG images under
 *   `public/watch-glimpses/` so the full watch never ships to the browser.
 * - Update `src` filenames below if your exported assets use `.jpg` or custom names.
 */
export const WATCH_GLIMPSE_MANIFEST: readonly WatchGlimpseEntry[] = [
  {
    id: "glimpse-1",
    order: 1,
    src: "/watch-glimpses/glimpse-1.png",
    alt: "Approved GTC detail glimpse 1",
    stages: ["adult-check"],
  },
  {
    id: "glimpse-2",
    order: 2,
    src: "/watch-glimpses/glimpse-2.png",
    alt: "Approved GTC detail glimpse 2",
    stages: ["contact-email", "contact-phone"],
  },
  {
    id: "glimpse-3",
    order: 3,
    src: "/watch-glimpses/glimpse-3.png",
    alt: "Approved GTC detail glimpse 3",
    stages: ["contact-city", "summary"],
  },
] as const;

export function getGlimpseForStage(stage: SceneId): WatchGlimpseEntry | null {
  return (
    WATCH_GLIMPSE_MANIFEST.find((entry) => entry.stages.includes(stage)) ?? null
  );
}
