import { z } from "zod";
import type { ReservationFormState, SceneId } from "@/types/reservation";

const firstName = z.string().trim().min(1, "Please enter your name.").max(50)
  .regex(/\p{L}/u, "Include at least one letter in your name.")
  .refine(value => !/\p{Cc}/u.test(value), "Please enter your name on one line.");
const email = z.string().trim().toLowerCase().max(120).email("Enter a valid email address.");
const phone = z.string().trim().regex(/^\+?[\d ().-]+$/, "Enter a valid mobile number.")
  .transform(value => value.replace(/[ ().-]/g, ""))
  .pipe(z.string().regex(/^\+?\d{10,15}$/, "Enter a phone number with 10 to 15 digits."));
const city = z.string().trim().min(1, "Please enter your city.").max(80);
const privacyConsent = z.literal(true, { error: "Please review and accept the privacy notice." });

export const reservationSubmissionSchema = z.strictObject({
  firstName, email, phone, city, privacyConsent, marketingConsent: z.boolean(),
});

const questions = {
  name: "firstName",
  "contact-city": "city",
  "contact-email": "email",
  "contact-phone": "phone",
  privacy: "privacyConsent",
} as const;

export function validateScene(scene: SceneId, state: ReservationFormState) {
  if (!(scene in questions)) return;
  const field = questions[scene as keyof typeof questions];
  return reservationSubmissionSchema.shape[field].safeParse(state[field]).error?.issues[0].message;
}
