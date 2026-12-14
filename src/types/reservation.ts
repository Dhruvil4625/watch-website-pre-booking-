export type SceneId =
  | "opening"
  | "name"
  | "adult-check"
  | "contact-email"
  | "contact-phone"
  | "contact-city"
  | "privacy"
  | "summary"
  | "success";

export interface ReservationFormState {
  firstName: string;
  isAdult: boolean | null;
  email: string;
  phone: string;
  city: string;
  privacyConsent: boolean;
  marketingConsent: boolean;
  reservationId: string;
  createdAt: string;
}

export type ReservationSubmissionPayload = Omit<
  ReservationFormState,
  "reservationId" | "createdAt"
>;

export interface ReservationRecord extends ReservationFormState {
  isAdult: true;
  privacyConsent: true;
}

export interface ApiReservationResponse {
  ok: boolean;
  reservationId?: string;
  createdAt?: string;
  storage?: "google-sheets" | "local-dev";
  error?: string;
  fieldErrors?: Partial<Record<keyof ReservationFormState, string>>;
}
