import { z } from "zod";
import type { ReservationFormState, SceneId } from "@/types/reservation";

export const firstNameSchema = z
  .string()
  .trim()
  .min(2, "Please enter at least 2 characters for your name.")
  .max(50, "Name must be 50 characters or fewer.")
  .regex(/^[\p{L}\s.'-]+$/u, "Please enter a valid first name using letters.");

export const emailSchema = z
  .string()
  .trim()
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

export const citySchema = z
  .string()
  .trim()
  .min(2, "Please enter your city.")
  .max(80, "City name is too long.");

export const reservationSubmissionSchema = z.object({
  firstName: firstNameSchema,
  isAdult: z.literal(true, {
    error: "You must confirm that you are 18 years or older to continue.",
  }),
  email: emailSchema,
  phone: phoneSchema,
  city: citySchema,
  privacyConsent: z.literal(true, {
    error: "Please review and accept the privacy notice to submit your reservation.",
  }),
  marketingConsent: z.boolean().optional().default(false),
});

export type ValidatedReservationInput = z.infer<typeof reservationSubmissionSchema>;

/**
 * Validates only the current scene's input on the client so progression
 * uses the exact same rules enforced by the server route.
 */
export function validateScene(
  scene: SceneId,
  state: ReservationFormState
): { valid: boolean; message?: string } {
  switch (scene) {
    case "name": {
      const res = firstNameSchema.safeParse(state.firstName);
      return res.success
        ? { valid: true }
        : { valid: false, message: res.error.issues[0]?.message };
    }
    case "adult-check": {
      if (state.isAdult === true) return { valid: true };
      if (state.isAdult === false) {
        return {
          valid: false,
          message: "Pre-booking is currently intended for adults aged 18 and above.",
        };
      }
      return { valid: false, message: "Please select Yes or No to continue." };
    }
    case "contact-email": {
      const res = emailSchema.safeParse(state.email);
      return res.success
        ? { valid: true }
        : { valid: false, message: res.error.issues[0]?.message };
    }
    case "contact-phone": {
      const res = phoneSchema.safeParse(state.phone);
      return res.success
        ? { valid: true }
        : { valid: false, message: res.error.issues[0]?.message };
    }
    case "contact-city": {
      const res = citySchema.safeParse(state.city);
      return res.success
        ? { valid: true }
        : { valid: false, message: res.error.issues[0]?.message };
    }
    case "privacy": {
      if (state.privacyConsent) return { valid: true };
      return {
        valid: false,
        message: "Please confirm you have reviewed the privacy notice before continuing.",
      };
    }
    default:
      return { valid: true };
  }
}
