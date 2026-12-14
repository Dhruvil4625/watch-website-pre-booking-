import type { ReservationFormState } from "@/types/reservation";
import type { testOfferSchema } from "@/server/offer";
import type { z } from "zod";

export type Offer = z.infer<typeof testOfferSchema> & { version: string };
export interface CheckoutParameters {
  key: string;
  order_id: string;
  amount: number;
  currency: "INR";
}

export interface PaymentResult {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

export interface BookingStatus {
  reference: string;
  status: "pending" | "ready" | "failed" | "confirmed";
  refunded: number;
  reviewRequired: boolean;
  documentReady: boolean;
  customer?: ReservationFormState;
  offer: Offer;
}

export interface CheckoutState {
  offer: Offer | null;
  enabled: boolean;
  booking: BookingStatus | null;
  checkout?: CheckoutParameters;
}

export function money(paise: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);
}
