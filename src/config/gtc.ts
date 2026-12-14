import type { ReservationFormState, SceneId } from "@/types/reservation";

/**
 * Core configuration for GTC (Gujarat Time Watch Company) pre-booking.
 * Product glimpse images live separately in `src/config/glimpses.ts`.
 */
export const GTC_CONFIG = {
  brand: {
    shortName: "GTC",
    fullName: "Gujarat Time Watch Company",
    location: "Surat, 2026, India",
    privacyEmail: "privacy@gtcwatches.in",
  },
  panorama: {
    url: "/panoramas/gtc-panorama.jpg",
  },
  sceneOrder: [
    "opening",
    "name",
    "adult-check",
    "contact-email",
    "contact-phone",
    "contact-city",
    "privacy",
    "summary",
    "success",
  ] satisfies SceneId[],
  initialFormState: {
    firstName: "",
    isAdult: null,
    email: "",
    phone: "",
    city: "",
    privacyConsent: false,
    marketingConsent: false,
    reservationId: "",
    createdAt: "",
  } satisfies ReservationFormState,
} as const;
