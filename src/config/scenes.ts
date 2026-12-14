import type { SceneId } from "@/types/reservation";

export type StagePhase = SceneId | "entering";

interface Landscape {
  file: string;
  /** Horizontal focal point for the narrow portrait crop. */
  focus: number;
  /** Fraction of the image below which highlights are water reflections. */
  waterline?: number;
}

// Scenery is independent of answers and of the approved product manifest.
export const LANDSCAPES: Record<SceneId, Landscape> = {
  opening: { file: "lake", focus: 84, waterline: 0.76 },
  name: { file: "stepwell", focus: 81, waterline: 0.93 },
  "about-age": { file: "jali", focus: 80 },
  "contact-city": { file: "rooftops", focus: 87 },
  "contact-email": { file: "kutch", focus: 79, waterline: 0.58 },
  "contact-phone": { file: "patola", focus: 78 },
  "billing-delivery": { file: "haveli", focus: 80 },
  privacy: { file: "banyan", focus: 77 },
  summary: { file: "modhera", focus: 88, waterline: 0.72 },
  verifying: { file: "diya", focus: 79, waterline: 0.68 },
  success: { file: "dawn", focus: 78, waterline: 0.65 },
};

export function landscapeUrl(scene: SceneId) {
  return `/landscapes/${LANDSCAPES[scene].file}.webp`;
}
