import type { SceneId } from "@/types/reservation";

export type InterludeId =
  | "entering"
  | "interlude-crown"
  | "interlude-craft"
  | "interlude-rotor";

export type StagePhase = SceneId | InterludeId;

export interface LandscapeConfig {
  /** Video asset served from `public/videos/`. */
  videoSrc: string;
  /** Landscape poster image under `public/landscapes/` for reduced motion & fallback. */
  file: string;
  /** Horizontal focal point for narrow portrait crop. */
  focus: number;
  /** Fraction of image below which highlights shimmer softly in reduced-motion/poster mode. */
  waterline?: number;
}

export interface VideoInterludeConfig {
  id: InterludeId;
  targetScene: SceneId;
  videoSrc: string;
  durationMs: number;
  eyebrow: string;
  headlinePrimary: string;
  headlineAccent: string;
  subheadline: string;
}

export const VIDEO_ASSETS = {
  review: "/videos/GTC-Review-Desktop.mp4",
  crown: "/videos/GTC-Crown-Gold-Desktop.mp4",
  bracelet: "/videos/GTC-Bracelet-Web.mp4",
  rotor: "/videos/GTC-Rotor-Web.mp4",
} as const;

/**
 * Per-scene background video + fallback landscape configuration.
 * Consecutive scenes sharing the same `videoSrc` keep playing continuously
 * without restarting, while chapter transitions crossfade to the next video.
 */
export const LANDSCAPES: Record<SceneId, LandscapeConfig> = {
  opening: {
    videoSrc: VIDEO_ASSETS.review,
    file: "stepwell",
    focus: 76,
    waterline: 0.9,
  },
  name: {
    videoSrc: VIDEO_ASSETS.review,
    file: "stepwell",
    focus: 76,
    waterline: 0.9,
  },
  "about-age": {
    videoSrc: VIDEO_ASSETS.crown,
    file: "jali",
    focus: 76,
  },
  "contact-city": {
    videoSrc: VIDEO_ASSETS.crown,
    file: "rooftops",
    focus: 76,
  },
  "contact-email": {
    videoSrc: VIDEO_ASSETS.bracelet,
    file: "kutch",
    focus: 75,
    waterline: 0.58,
  },
  "contact-phone": {
    videoSrc: VIDEO_ASSETS.bracelet,
    file: "patola",
    focus: 75,
  },
  "billing-delivery": {
    videoSrc: VIDEO_ASSETS.bracelet,
    file: "haveli",
    focus: 75,
  },
  privacy: {
    videoSrc: VIDEO_ASSETS.bracelet,
    file: "banyan",
    focus: 75,
  },
  summary: {
    videoSrc: VIDEO_ASSETS.rotor,
    file: "modhera",
    focus: 75,
    waterline: 0.72,
  },
  verifying: {
    videoSrc: VIDEO_ASSETS.rotor,
    file: "diya",
    focus: 75,
    waterline: 0.68,
  },
  success: {
    videoSrc: VIDEO_ASSETS.rotor,
    file: "dawn",
    focus: 75,
    waterline: 0.65,
  },
};

export const VIDEO_INTERLUDES: Record<InterludeId, VideoInterludeConfig> = {
  entering: {
    id: "entering",
    targetScene: "name",
    videoSrc: VIDEO_ASSETS.review,
    durationMs: 2600,
    eyebrow: "Gujarat Time Watch Company",
    headlinePrimary: "Forget Swiss.",
    headlineAccent: "Time begins in Gujarat.",
    subheadline: "Step into our world before you place your reservation.",
  },
  "interlude-crown": {
    id: "interlude-crown",
    targetScene: "about-age",
    videoSrc: VIDEO_ASSETS.crown,
    durationMs: 3800,
    eyebrow: "Welcome, {name} · Authenticity First",
    headlinePrimary: "Stop wearing",
    headlineAccent: "copy watches.",
    subheadline: "Original engineering, milled steel, and our signature gold crest — built without shortcuts.",
  },
  "interlude-craft": {
    id: "interlude-craft",
    targetScene: "contact-email",
    videoSrc: VIDEO_ASSETS.bracelet,
    durationMs: 3800,
    eyebrow: "Chapter II · Horological Craftsmanship",
    headlinePrimary: "Experience real luxury",
    headlineAccent: "and craftsmanship.",
    subheadline: "Every brushed link and dial detail shaped with enduring discipline.",
  },
  "interlude-rotor": {
    id: "interlude-rotor",
    targetScene: "summary",
    videoSrc: VIDEO_ASSETS.rotor,
    durationMs: 4000,
    eyebrow: "Chapter III · Before Shipment & Payment",
    headlinePrimary: "It’s Time",
    headlineAccent: "From Gujarat Time Company.",
    subheadline: "Review your shipment address and pre-booking payment.",
  },
};

export function landscapeUrl(scene: SceneId): string {
  return `/landscapes/${LANDSCAPES[scene].file}.webp`;
}

export function resolveStageScene(phase: StagePhase): SceneId {
  if (phase in VIDEO_INTERLUDES) {
    return VIDEO_INTERLUDES[phase as InterludeId].targetScene;
  }
  return phase as SceneId;
}

export function resolveStageVideo(phase: StagePhase): string {
  if (phase in VIDEO_INTERLUDES) {
    return VIDEO_INTERLUDES[phase as InterludeId].videoSrc;
  }
  return LANDSCAPES[phase as SceneId].videoSrc;
}
