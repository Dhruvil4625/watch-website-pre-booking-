import type { SceneId } from "@/types/reservation";

export type StagePhase = SceneId | "entering";

export type ForegroundAccent = "none" | "edge-sweep" | "quiet" | "final-glint";

export interface PanoramaStepView {
  /** Horizontal viewing angle in degrees (-180..180). 0 faces the center sunset & sunken stepwell. */
  yawDeg: number;
  /** Vertical viewing angle in degrees (-35..35). Positive tilts toward the sky; negative toward stone steps. */
  pitchDeg: number;
  /** Desktop vertical field of view in degrees (~56-68). */
  fov: number;
  /** Camera turn duration in seconds when entering this step. */
  transitionDuration: number;
  /** Subtle HTML foreground light/scrim behavior for this step. */
  foregroundAccent: ForegroundAccent;
  /** Local scrim darkness behind the question (0..1) to preserve legibility without darkening the whole panorama. */
  scrimStrength: number;
  /** When true, pauses incidental pointer/ambient motion so reading or typing stays completely steady. */
  steadyForInput: boolean;
}

/**
 * Per-step panoramic viewing directions for GTC.
 * Adjust yawDeg, pitchDeg, fov, and transitionDuration here to refine
 * where the camera looks inside /panoramas/gtc-panorama.jpg at each question.
 */
export const PANORAMA_VIEWS: Record<StagePhase, PanoramaStepView> = {
  opening: {
    yawDeg: -52,
    pitchDeg: 1,
    fov: 66,
    transitionDuration: 0.9,
    foregroundAccent: "none",
    scrimStrength: 0.24,
    steadyForInput: false,
  },
  entering: {
    yawDeg: 0,
    pitchDeg: 6,
    fov: 65,
    transitionDuration: 1.2,
    foregroundAccent: "edge-sweep",
    scrimStrength: 0.22,
    steadyForInput: true,
  },
  name: {
    yawDeg: 0,
    pitchDeg: 6,
    fov: 65,
    transitionDuration: 0.8,
    foregroundAccent: "none",
    scrimStrength: 0.28,
    steadyForInput: true,
  },
  "about-age": {
    yawDeg: 46,
    pitchDeg: -2,
    fov: 64,
    transitionDuration: 0.85,
    foregroundAccent: "edge-sweep",
    scrimStrength: 0.28,
    steadyForInput: false,
  },
  "contact-city": {
    yawDeg: 94,
    pitchDeg: 2,
    fov: 65,
    transitionDuration: 0.85,
    foregroundAccent: "none",
    scrimStrength: 0.3,
    steadyForInput: true,
  },
  "contact-email": {
    yawDeg: 142,
    pitchDeg: 5,
    fov: 66,
    transitionDuration: 0.8,
    foregroundAccent: "quiet",
    scrimStrength: 0.32,
    steadyForInput: true,
  },
  "contact-phone": {
    yawDeg: -165,
    pitchDeg: 3,
    fov: 66,
    transitionDuration: 0.8,
    foregroundAccent: "quiet",
    scrimStrength: 0.32,
    steadyForInput: true,
  },
  "billing-delivery": {
    yawDeg: -124,
    pitchDeg: 4,
    fov: 66,
    transitionDuration: 0.8,
    foregroundAccent: "quiet",
    scrimStrength: 0.33,
    steadyForInput: true,
  },
  privacy: {
    yawDeg: -82,
    pitchDeg: 5,
    fov: 66,
    transitionDuration: 0.85,
    foregroundAccent: "quiet",
    scrimStrength: 0.34,
    steadyForInput: true,
  },
  summary: {
    yawDeg: -32,
    pitchDeg: -2,
    fov: 64,
    transitionDuration: 0.85,
    foregroundAccent: "none",
    scrimStrength: 0.32,
    steadyForInput: true,
  },
  verifying: {
    yawDeg: -14,
    pitchDeg: 2,
    fov: 65,
    transitionDuration: 0.7,
    foregroundAccent: "quiet",
    scrimStrength: 0.3,
    steadyForInput: true,
  },
  success: {
    yawDeg: 0,
    pitchDeg: 5,
    fov: 68,
    transitionDuration: 0.9,
    foregroundAccent: "final-glint",
    scrimStrength: 0.26,
    steadyForInput: false,
  },
};
