import type { SceneId } from "@/types/reservation";

interface ApprovedGlimpse {
  src: `/watch-glimpses/${string}.${"png" | "jpg" | "jpeg"}`;
  alt: string;
}

// List only founder-approved, already partial views in presentation order.
// Never put a full product image in public, even as the source for a crop.
export const WATCH_GLIMPSE_MANIFEST: readonly ApprovedGlimpse[] = [];

const slots: Partial<Record<SceneId, number>> = {
  "contact-city": 1,
  "contact-email": 2,
  "contact-phone": 3,
  privacy: 3,
  summary: 3,
  success: 3,
};

export function getGlimpseForStage(stage: SceneId) {
  const slot = slots[stage];
  if (!slot) return null;
  // Reuse the final supplied view if there are fewer approved images than slots.
  const asset = WATCH_GLIMPSE_MANIFEST[slot - 1] ?? WATCH_GLIMPSE_MANIFEST.at(-1);
  return { slot, asset };
}
