import type { ReservationFormState, SceneId } from "@/types/reservation";

// The pre-booking deposit is ₹1,000. All payment APIs use integer paise.
export const DEPOSIT_PAISE = 100_000;

/**
 * Core configuration for GTC (Gujarat Time Watch Company) pre-booking.
 * Commercial pricing and merchant approvals live server-side in `src/server/pricingService.ts`.
 */
export const GTC_CONFIG = {
  brand: {
    shortName: "GTC",
    fullName: "Gujarat Time Watch Company",
    location: "Surat, Gujarat, India",
    privacyEmail: "privacy@gtcwatches.in",
    logoUrl: "/brand/gtc-logo.png",
  },
  panorama: {
    url: "/panoramas/gtc-panorama.jpg",
  },
  sceneOrder: [
    "opening", "preview", "name", "contact", "billing-delivery",
    "summary", "verifying", "success",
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
