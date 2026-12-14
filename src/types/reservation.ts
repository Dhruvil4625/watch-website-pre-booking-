export type SceneId =
  | "opening"
  | "name"
  | "contact-email"
  | "contact-phone"
  | "contact-city"
  | "privacy"
  | "summary"
  | "success";

export interface ReservationFormState {
  firstName: string;
  email: string;
  phone: string;
  city: string;
  privacyConsent: boolean;
  marketingConsent: boolean;
}
