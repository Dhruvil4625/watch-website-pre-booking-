export type SceneId =
  | "opening" | "preview" | "name" | "contact" | "billing-delivery"
  | "summary" | "verifying" | "success";

export type AgeBracket = "18+" | "under-18";

export type PaymentMode = "test" | "live";

export type BookingStatus =
  | "DRAFT_SAVED"
  | "PAYMENT_PENDING"
  | "CAPTURE_PENDING"
  | "CONFIRMED"
  | "PAYMENT_FAILED"
  | "REFUNDED";

export type PaymentAttemptStatus =
  | "ORDER_CREATED"
  | "AUTHORIZED"
  | "CAPTURED"
  | "FAILED"
  | "REFUNDED";

export type BillingDocumentType =
  | "ADVANCE_PAYMENT_RECEIPT"
  | "PREORDER_RECEIPT";

export interface OfferSnapshot {
  version: string;
  brandDisplayName: string;
  legalMerchantName: string;
  merchantAddress: string;
  supportEmail: string;
  gstin: string | null;
  hsnCode: string | null;
  productDescription: string;
  currency: "INR";
  bookingType: "advance_deposit" | "full_preorder" | "PENDING";
  fullPricePaise: number | null;
  amountDueNowPaise: number | null;
  isTestSampleAmount: boolean;
  quantity: number;
  taxConfiguration: string;
  shippingConfiguration: string;
  remainingBalanceTerms: string;
  deliveryEstimate: string;
  refundCancellationPolicy: string;
  termsVersion: string;
  privacyNoticeVersion: string;
  paymentMode: PaymentMode;
  livePaymentsEnabled: boolean;
  razorpayConfigured: boolean;
  checkoutEnabled: boolean;
  missingApprovals: string[];
}

export interface ReservationFormState {
  firstName: string;
  ageBracket: AgeBracket | "";
  city: string;
  email: string;
  phone: string;
  addressLine1: string;
  state: string;
  postalCode: string;
  privacyConsent: boolean;
  marketingConsent: boolean;
  termsAccepted: boolean;
  bookingId: string;
  bookingReference: string;
  bookingToken: string;
  bookingStatus: BookingStatus | "";
  amountDuePaise: number | null;
  amountPaidPaise: number | null;
  paymentMode: PaymentMode;
  razorpayPaymentId: string;
  documentNumber: string;
  documentReady: boolean;
  notificationStatus: string;
  confirmedAt: string;
  createdAt: string;
}

export interface BookingCreatePayload {
  firstName: string;
  ageBracket: Exclude<AgeBracket, "under-18">;
  city: string;
  email: string;
  phone: string;
  addressLine1: string;
  state: string;
  postalCode: string;
  privacyConsent: true;
  marketingConsent: boolean;
  termsAccepted: true;
  termsVersion: string;
  offerVersion: string;
}

export interface BookingCreateResponse {
  code?: string;
  revision?: string;
  ok: boolean;
  bookingId?: string;
  bookingReference?: string;
  bookingToken?: string;
  bookingStatus?: BookingStatus;
  offerSnapshot?: OfferSnapshot;
  createdAt?: string;
  error?: string;
  fieldErrors?: Partial<Record<keyof ReservationFormState, string>>;
}

export interface CreateOrderResponse {
  ok: boolean;
  code?: string;
  keyId?: string;
  orderId?: string;
  amountPaise?: number;
  currency?: "INR";
  bookingId?: string;
  bookingReference?: string;
  paymentMode?: PaymentMode;
  isTestSampleAmount?: boolean;
  prefill?: {
    name: string;
    email: string;
    contact: string;
  };
  error?: string;
}

export interface VerifyPaymentResponse {
  ok: boolean;
  status?: BookingStatus;
  bookingId?: string;
  bookingReference?: string;
  amountPaidPaise?: number;
  razorpayPaymentId?: string;
  paymentMode?: PaymentMode;
  documentNumber?: string;
  documentReady?: boolean;
  notificationStatus?: string;
  confirmedAt?: string;
  message?: string;
  error?: string;
}

export interface BookingStatusResponse {
  canRetry?: boolean;
  hasOrder?: boolean;
  details?: Omit<BookingCreatePayload, "privacyConsent" | "termsAccepted" | "offerVersion" | "termsVersion">;
  revision?: string;
  ok: boolean;
  bookingId?: string;
  bookingReference?: string;
  bookingStatus?: BookingStatus;
  firstName?: string;
  city?: string;
  email?: string;
  phone?: string;
  paymentMode?: PaymentMode;
  amountDuePaise?: number;
  amountPaidPaise?: number;
  razorpayPaymentId?: string;
  offerSnapshot?: OfferSnapshot;
  documentNumber?: string | null;
  documentType?: BillingDocumentType | null;
  documentReady?: boolean;
  notificationStatus?: string | null;
  confirmedAt?: string | null;
  createdAt?: string;
  error?: string;
}
