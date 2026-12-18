import {
  createHash,
  randomBytes,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { getDb, withWriteTransaction } from "@/server/db";
import { getServerOfferSnapshot } from "@/server/pricingService";
import type { ValidatedBookingInput } from "@/lib/validation";
import type {
  BillingDocumentType,
  BookingStatus,
  OfferSnapshot,
  PaymentMode,
} from "@/types/reservation";

export interface StoredBookingRow {
  id: string;
  booking_reference: string;
  access_token_hash: string;
  first_name: string;
  age_bracket: string;
  email: string;
  phone: string;
  city: string;
  address_line1: string;
  address_state: string;
  postal_code: string;
  privacy_consent: number;
  privacy_notice_version: string;
  marketing_consent: number;
  terms_accepted: number;
  terms_version: string;
  offer_snapshot_json: string;
  amount_due_paise: number;
  amount_paid_paise: number;
  payment_mode: PaymentMode;
  booking_status: BookingStatus;
  razorpay_order_id: string | null;
  created_at: string;
  updated_at: string;
  confirmed_at: string | null;
}

export function hashAccessToken(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}

function generateBookingReference(paymentMode: PaymentMode): string {
  const code = randomInt(100000, 999999);
  const tag = paymentMode === "test" ? "TEST" : String(new Date().getUTCFullYear());
  return `GTC-${tag}-${code}`;
}

export function extractTokenFromRequest(
  request: Request,
  explicitToken?: string | null
): string | null {
  if (explicitToken && explicitToken.trim()) {
    return explicitToken.trim();
  }
  const headerToken = request.headers.get("x-booking-token")?.trim();
  if (headerToken) return headerToken;

  const auth = request.headers.get("authorization")?.trim();
  if (auth && auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }

  return null;
}

export function checkReviewedOffer(input: ValidatedBookingInput) {
  const offer = getServerOfferSnapshot();
  if (!offer.checkoutEnabled) throw new Error("CHECKOUT_UNAVAILABLE");
  if (input.offerVersion !== offer.version || input.termsVersion !== offer.termsVersion) {
    throw new Error("OFFER_CHANGED");
  }
  return offer;
}

export function createBookingRecord(input: ValidatedBookingInput): {
  booking: StoredBookingRow;
  bookingToken: string;
  offerSnapshot: OfferSnapshot;
} {
  const offerSnapshot = checkReviewedOffer(input);
  const bookingId = randomUUID();
  const bookingToken = randomBytes(32).toString("base64url");
  const accessTokenHash = hashAccessToken(bookingToken);
  const now = new Date().toISOString();

  const booking = withWriteTransaction((db) => {
    let reference = generateBookingReference(offerSnapshot.paymentMode);
    for (let attempt = 0; attempt < 5; attempt++) {
      const existing = db
        .prepare("SELECT id FROM bookings WHERE booking_reference = ?")
        .get(reference);
      if (!existing) break;
      reference = generateBookingReference(offerSnapshot.paymentMode);
    }

    db.prepare(
      `INSERT INTO bookings (
        id, booking_reference, access_token_hash,
        first_name, age_bracket, email, phone, city,
        address_line1, address_state, postal_code,
        privacy_consent, privacy_notice_version,
        marketing_consent, terms_accepted, terms_version,
        offer_snapshot_json, amount_due_paise, amount_paid_paise,
        payment_mode, booking_status, razorpay_order_id,
        created_at, updated_at, confirmed_at
      ) VALUES (
        ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?,
        ?, ?,
        ?, ?, ?,
        ?, ?, 0,
        ?, 'DRAFT_SAVED', NULL,
        ?, ?, NULL
      )`
    ).run(
      bookingId,
      reference,
      accessTokenHash,
      input.firstName,
      input.ageBracket,
      input.email,
      input.phone,
      input.city,
      input.addressLine1,
      input.state,
      input.postalCode,
      1,
      offerSnapshot.privacyNoticeVersion,
      input.marketingConsent ? 1 : 0,
      1,
      offerSnapshot.termsVersion,
      JSON.stringify(offerSnapshot),
      offerSnapshot.amountDueNowPaise as number,
      offerSnapshot.paymentMode,
      now,
      now
    );

    return db
      .prepare("SELECT * FROM bookings WHERE id = ?")
      .get(bookingId) as unknown as StoredBookingRow;
  });

  return { booking, bookingToken, offerSnapshot };
}

export function getBookingByIdOrRef(idOrRef: string): StoredBookingRow | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM bookings WHERE id = ? OR booking_reference = ?")
    .get(idOrRef, idOrRef);
  return (row as unknown as StoredBookingRow) ?? null;
}

export function authorizeBookingAccess(
  idOrRef: string,
  rawToken: string | null
): StoredBookingRow | null {
  if (!idOrRef || !rawToken) return null;
  const booking = getBookingByIdOrRef(idOrRef);
  if (!booking) return null;

  const candidateHash = hashAccessToken(rawToken);
  const a = Buffer.from(candidateHash, "utf8");
  const b = Buffer.from(booking.access_token_hash, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return null;
  }
  return booking;
}

export function parseOfferSnapshot(booking: StoredBookingRow): OfferSnapshot {
  return JSON.parse(booking.offer_snapshot_json) as OfferSnapshot;
}

export function getBookingDetailedStatus(booking: StoredBookingRow) {
  const db = getDb();
  const doc = db
    .prepare(
      `SELECT id, document_number, document_type, issued_at
       FROM billing_documents
       WHERE booking_id = ?
       ORDER BY issued_at DESC
       LIMIT 1`
    )
    .get(booking.id) as
    | {
        id: string;
        document_number: string;
        document_type: BillingDocumentType;
        issued_at: string;
      }
    | undefined;

  const latestAttempt = db
    .prepare(
      `SELECT razorpay_payment_id, status, failure_description
       FROM payment_attempts
       WHERE booking_id = ?
       ORDER BY CASE WHEN status IN ('CAPTURED', 'REFUNDED') THEN 0 ELSE 1 END, updated_at DESC
       LIMIT 1`
    )
    .get(booking.id) as
    | {
        razorpay_payment_id: string | null;
        status: string;
        failure_description: string | null;
      }
    | undefined;

  const notif = db
    .prepare(
      `SELECT status
       FROM notifications
       WHERE booking_id = ?
       ORDER BY created_at DESC
       LIMIT 1`
    )
    .get(booking.id) as { status: string } | undefined;

  return {
    booking,
    offerSnapshot: parseOfferSnapshot(booking),
    document: doc ?? null,
    latestPayment: latestAttempt ?? null,
    notificationStatus: notif?.status ?? null,
  };
}
