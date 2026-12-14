import type { SceneId } from "@/types/reservation";

// Fixed camera position and lens. Only the horizontal viewing direction changes.
export const PANORAMA_YAW: Record<SceneId, number> = {
  opening: -43,
  name: -32,
  "contact-email": -2,
  "contact-phone": 6,
  "contact-city": -15,
  privacy: -9,
  summary: -21,
  success: -30,
};
