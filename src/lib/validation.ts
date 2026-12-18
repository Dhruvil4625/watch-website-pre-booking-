import { z } from "zod";
import type { AgeBracket, ReservationFormState, SceneId } from "@/types/reservation";

export const AGE_BRACKET_OPTIONS: { id: AgeBracket; label: string }[] = [
  { id: "18+", label: "Yes, I’m 18 or older" },
  { id: "under-18", label: "I’m under 18" },
];

export const firstNameSchema = z
  .string()
  .trim()
  .min(2, "Please enter at least 2 characters for your name.")
  .max(50, "Name must be 50 characters or fewer.")
  .regex(
    /^[\p{L}\p{M}\s.'-]+$/u,
    "Please enter a valid first name using letters."
  );

export const adultAgeBracketSchema = z.literal("18+", {
  error: "Please confirm that you are 18 or older.",
});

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

export const phoneSchema = z.string().trim().max(24)
  .refine((v) => /^[+]?\d[\d ().-]*$/.test(v) && /^\d{10,15}$/.test(v.replace(/\D/g, "")),
    "Enter a valid phone number, including your country code if needed.");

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

export const postalCodeSchema = z.string().trim()
  .regex(/^[1-9]\d{5}$/, "Enter a six-digit Indian PIN code, such as 395007.");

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

export const bookingCreateSchema = z.strictObject({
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
  termsVersion: z.string().trim().min(1).max(100),
  offerVersion: z.string().regex(/^[a-f0-9]{64}$/),
});

export type ValidatedBookingInput = z.infer<typeof bookingCreateSchema>;

const fields = {
  name: ["firstName", "ageBracket"],
  contact: ["email", "phone"],
  "billing-delivery": ["addressLine1", "city", "state", "postalCode"],
  summary: ["privacyConsent", "termsAccepted"],
  opening: [], preview: [], verifying: [], success: [],
} as const;

export type Field = (typeof fields)[SceneId][number];
export type FieldErrors = Partial<Record<Field, string>>;

export function validateFields(scene: SceneId, form: ReservationFormState): FieldErrors {
  const errors: FieldErrors = {};
  for (const field of fields[scene]) {
    const parsed = bookingCreateSchema.shape[field].safeParse(form[field]);
    if (!parsed.success) errors[field] = parsed.error.issues[0]?.message;
  }
  return errors;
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
