import type { ReservationFormState, SceneId } from "@/types/reservation";

/**
 * Core configuration for GTC (Gujarat Time Watch Company) pre-booking.
 * Product glimpse images live separately in `src/config/glimpses.ts`.
 */
export const GTC_CONFIG = {
  brand: {
    shortName: "GTC",
    fullName: "Gujarat Time Watch Company",
    location: "Surat, Gujarat",
  },
  panorama: {
    url: "/panoramas/gtc-panorama.jpg",
  },
  sceneOrder: [
    "opening",
    "name",
    "contact-city",
    "contact-email",
    "contact-phone",
    "privacy",
    "summary",
    "success",
  ] as SceneId[],
  initialFormState: {
    firstName: "",
    email: "",
    phone: "",
    city: "",
    privacyConsent: false,
    marketingConsent: false,
  } satisfies ReservationFormState,
} as const;
