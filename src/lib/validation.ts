import { z } from "zod";
import type { AgeBracket, ReservationFormState, SceneId } from "@/types/reservation";

export const AGE_BRACKET_OPTIONS: readonly {
  id: AgeBracket;
  label: string;
  subtitle: string;
}[] = [
  { id: "18-24", label: "18–24", subtitle: "Adult pre-booking eligible" },
  { id: "25-34", label: "25–34", subtitle: "Adult pre-booking eligible" },
  { id: "35-44", label: "35–44", subtitle: "Adult pre-booking eligible" },
  { id: "45-54", label: "45–54", subtitle: "Adult pre-booking eligible" },
  { id: "55+", label: "55+", subtitle: "Adult pre-booking eligible" },
  {
    id: "under-18",
    label: "Under 18",
    subtitle: "Requires guardian policy (checkout disabled)",
  },
];

export const ADULT_AGE_BRACKETS = new Set<AgeBracket>([
  "18-24",
  "25-34",
  "35-44",
  "45-54",
  "55+",
]);

export const firstNameSchema = z
  .string()
  .trim()
  .min(2, "Please enter at least 2 characters for your name.")
  .max(50, "Name must be 50 characters or fewer.")
  .regex(
    /^[\p{L}\p{M}\s.'-]+$/u,
    "Please enter a valid first name using letters."
  );

export const adultAgeBracketSchema = z.enum(
  ["18-24", "25-34", "35-44", "45-54", "55+"],
  {
    error: "Please select an eligible age bracket (18+) to continue.",
  }
);

export const citySchema = z
  .string()
  .trim()
  .min(2, "Please enter your city.")
  .max(80, "City name is too long.");

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Please enter your email address.")
  .email("Please enter a valid email address (for example, aarav@example.com).")
  .max(120, "Email address is too long.");

/**
 * Accepts Indian 10-digit mobile numbers (+91 / 0 prefix optional)
 * as well as standard international phone numbers (10-15 digits).
 */
export const phoneSchema = z
  .string()
  .trim()
  .min(1, "Please enter your phone number.")
  .refine((val) => {
    const digits = val.replace(/[^\d]/g, "");
    return digits.length >= 10 && digits.length <= 15;
  }, "Please enter a valid 10-to-15-digit phone number (e.g. +91 98765 43210).");

export const addressLine1Schema = z
  .string()
  .trim()
  .min(5, "Please enter your street or apartment address.")
  .max(160, "Address must be 160 characters or fewer.");

export const stateSchema = z
  .string()
  .trim()
  .min(2, "Please enter your state or union territory.")
  .max(80, "State name is too long.");

export const postalCodeSchema = z
  .string()
  .trim()
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9\s-]{3,9}$/,
    "Please enter a valid 6-digit PIN code or postal code (e.g. 395007)."
  );

export const reservationSubmissionSchema = z.strictObject({
  firstName: firstNameSchema,
  email: emailSchema,
  phone: phoneSchema,
  city: citySchema,
  privacyConsent: z.literal(true, {
    error: "Please review and accept the privacy notice.",
  }),
  marketingConsent: z.boolean(),
});

export type ReservationSubmission = z.infer<typeof reservationSubmissionSchema>;

export const bookingCreateSchema = z.object({
  firstName: firstNameSchema,
  ageBracket: adultAgeBracketSchema,
  city: citySchema,
  email: emailSchema,
  phone: phoneSchema,
  addressLine1: addressLine1Schema,
  state: stateSchema,
  postalCode: postalCodeSchema,
  privacyConsent: z.literal(true, {
    error: "Please review and accept the privacy notice before continuing.",
  }),
  marketingConsent: z.boolean().optional().default(false),
  termsAccepted: z.literal(true, {
    error: "Please confirm the stated pre-booking terms before proceeding.",
  }),
  termsVersion: z.string().trim().max(40).optional(),
});

export type ValidatedBookingInput = z.infer<typeof bookingCreateSchema>;

/**
 * Validates only the current scene's input on the client so progression
 * enforces the exact same rules validated by the server.
 */
export function validateScene(
  scene: SceneId,
  state: ReservationFormState
): { valid: boolean; message?: string; field?: keyof ReservationFormState } {
  switch (scene) {
    case "name": {
      const res = firstNameSchema.safeParse(state.firstName);
      return res.success
        ? { valid: true }
        : { valid: false, field: "firstName", message: res.error.issues[0]?.message };
    }
    case "about-age": {
      if (!state.ageBracket) {
        return {
          valid: false,
          field: "ageBracket",
          message: "Please choose an age bracket to continue.",
        };
      }
      if (state.ageBracket === "under-18") {
        return {
          valid: false,
          field: "ageBracket",
          message:
            "Online payment pre-bookings require an adult (18+) until a guardian consent workflow is approved.",
        };
      }
      return { valid: true };
    }
    case "contact-city": {
      const res = citySchema.safeParse(state.city);
      return res.success
        ? { valid: true }
        : { valid: false, field: "city", message: res.error.issues[0]?.message };
    }
    case "contact-email": {
      const res = emailSchema.safeParse(state.email);
      return res.success
        ? { valid: true }
        : { valid: false, field: "email", message: res.error.issues[0]?.message };
    }
    case "contact-phone": {
      const res = phoneSchema.safeParse(state.phone);
      return res.success
        ? { valid: true }
        : { valid: false, field: "phone", message: res.error.issues[0]?.message };
    }
    case "billing-delivery": {
      const addr = addressLine1Schema.safeParse(state.addressLine1);
      if (!addr.success) {
        return {
          valid: false,
          field: "addressLine1",
          message: addr.error.issues[0]?.message,
        };
      }
      const st = stateSchema.safeParse(state.state);
      if (!st.success) {
        return {
          valid: false,
          field: "state",
          message: st.error.issues[0]?.message,
        };
      }
      const pin = postalCodeSchema.safeParse(state.postalCode);
      if (!pin.success) {
        return {
          valid: false,
          field: "postalCode",
          message: pin.error.issues[0]?.message,
        };
      }
      return { valid: true };
    }
    case "privacy": {
      if (state.privacyConsent) return { valid: true };
      return {
        valid: false,
        field: "privacyConsent",
        message: "Please confirm you have reviewed the privacy notice before continuing.",
      };
    }
    case "summary": {
      if (state.termsAccepted) return { valid: true };
      return {
        valid: false,
        field: "termsAccepted",
        message: "Please review and accept the stated booking terms before payment.",
      };
    }
    default:
      return { valid: true };
  }
}

export function formatInrFromPaise(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}
