import type { ReservationFormState, SceneId } from "@/types/reservation";

/**
 * Core configuration for GTC (Gujarat Time Watch Company) pre-booking.
 * Commercial pricing and merchant approvals live server-side in `src/server/pricingService.ts`.
 * Product glimpse images live separately in `src/config/glimpses.ts`.
 */
export const GTC_CONFIG = {
  brand: {
    shortName: "GTC",
    fullName: "Gujarat Time Watch Company",
    location: "Surat, 2026, India",
    privacyEmail: "privacy@gtcwatches.in",
    logoUrl: "/brand/gtc-logo.png",
  },
  panorama: {
    url: "/panoramas/gtc-panorama.jpg",
  },
  sceneOrder: [
    "opening",
    "name",
    "about-age",
    "contact-city",
    "contact-email",
    "contact-phone",
    "billing-delivery",
    "privacy",
    "summary",
    "verifying",
    "success",
  ] satisfies SceneId[],
  initialFormState: {
    firstName: "",
    ageBracket: "",
    city: "",
    email: "",
    phone: "",
    addressLine1: "",
    state: "",
    postalCode: "",
    privacyConsent: false,
    marketingConsent: false,
    termsAccepted: false,
    bookingId: "",
    bookingReference: "",
    bookingToken: "",
    bookingStatus: "",
    amountDuePaise: null,
    amountPaidPaise: null,
    paymentMode: "test",
    razorpayPaymentId: "",
    documentNumber: "",
    documentReady: false,
    notificationStatus: "",
    confirmedAt: "",
    createdAt: "",
  } satisfies ReservationFormState,
} as const;
