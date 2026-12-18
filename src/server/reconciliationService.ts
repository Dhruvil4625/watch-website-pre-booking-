import { randomUUID } from "node:crypto";
import { withWriteTransaction } from "@/server/db";
import {
  getBookingByIdOrRef,
  type StoredBookingRow,
} from "@/server/bookingService";
import {
  ensureBillingDocumentForPayment,
  type BillingDocumentRecord,
} from "@/server/invoiceService";
import {
  sendBookingConfirmationNotification,
  type NotificationResult,
} from "@/server/emailService";
import { syncBookingPaymentStateToSupabase } from "@/server/supabaseService";

export interface CaptureReconciliationResult {
  booking: StoredBookingRow;
  document: BillingDocumentRecord;
  notification: NotificationResult;
}

/**
 * Atomically records a verified CAPTURED payment against its booking, upgrades the
 * booking to CONFIRMED (idempotently), then issues one PDF billing receipt and
 * dispatches confirmation notification strictly after commit.
 */
export async function reconcilePaymentCaptured(params: {
  bookingId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  amountPaise: number;
  currency: string;
  verifiedVia: "checkout_callback" | "webhook" | "reconcile";
}): Promise<CaptureReconciliationResult> {
  if (params.currency !== "INR") {
    throw new Error("CURRENCY_MISMATCH");
  }

  const now = new Date().toISOString();

  const updatedBooking = withWriteTransaction((db) => {
    const booking = db
      .prepare("SELECT * FROM bookings WHERE id = ?")
      .get(params.bookingId) as unknown as StoredBookingRow | undefined;

    if (!booking) {
      throw new Error("BOOKING_NOT_FOUND");
    }
    if (booking.razorpay_order_id !== params.razorpayOrderId) {
      throw new Error("ORDER_MISMATCH");
    }
    if (params.amountPaise !== booking.amount_due_paise) {
      throw new Error("AMOUNT_MISMATCH");
    }

    if (!params.razorpayPaymentId?.trim()) throw new Error("PAYMENT_ID_REQUIRED");
    if (booking.booking_status === "REFUNDED") throw new Error("PAYMENT_REFUNDED");
    const existingAttempt = db
      .prepare("SELECT id, booking_id, razorpay_order_id, status FROM payment_attempts WHERE razorpay_payment_id = ?")
      .get(params.razorpayPaymentId) as { id: string; booking_id: string; razorpay_order_id: string; status: string } | undefined;
    if (existingAttempt && (existingAttempt.booking_id !== booking.id ||
        existingAttempt.razorpay_order_id !== params.razorpayOrderId || existingAttempt.status === "REFUNDED")) {
      throw new Error("PAYMENT_MISMATCH");
    }
    if (booking.booking_status === "CONFIRMED" && existingAttempt?.status !== "CAPTURED") {
      throw new Error("ALREADY_PAID");
    }

    if (existingAttempt) {
      db.prepare(
        `UPDATE payment_attempts
         SET status = 'CAPTURED',
             verified_via = ?,
             updated_at = ?,
             captured_at = COALESCE(captured_at, ?)
         WHERE id = ?`
      ).run(params.verifiedVia, now, now, existingAttempt.id);
    } else {
      db.prepare(
        `INSERT INTO payment_attempts (
          id, booking_id, razorpay_order_id, razorpay_payment_id,
          amount_paise, currency, status, verified_via,
          created_at, updated_at, captured_at
        ) VALUES (?, ?, ?, ?, ?, 'INR', 'CAPTURED', ?, ?, ?, ?)`
      ).run(
        randomUUID(),
        booking.id,
        params.razorpayOrderId,
        params.razorpayPaymentId,
        params.amountPaise,
        params.verifiedVia,
        now,
        now,
        now
      );
    }

    db.prepare(
      `UPDATE bookings
       SET booking_status = 'CONFIRMED', amount_paid_paise = ?, updated_at = ?,
           confirmed_at = COALESCE(confirmed_at, ?)
       WHERE id = ? AND booking_status != 'CONFIRMED'`
    ).run(params.amountPaise, now, now, booking.id);

    return db
      .prepare("SELECT * FROM bookings WHERE id = ?")
      .get(booking.id) as unknown as StoredBookingRow;
  });

  // Run billing PDF generation and email notification strictly AFTER commit.
  const doc = await ensureBillingDocumentForPayment(
    updatedBooking,
    params.razorpayPaymentId,
    params.amountPaise
  );

  const notification = await sendBookingConfirmationNotification(updatedBooking, doc);

  await syncBookingPaymentStateToSupabase({
    booking: updatedBooking,
    razorpayPaymentId: params.razorpayPaymentId,
    documentNumber: doc.document_number,
    notificationStatus: notification.status,
  });

  return {
    booking: updatedBooking,
    document: doc,
    notification,
  };
}

/**
 * Records an AUTHORIZED / capture-pending payment without prematurely confirming.
 */
export function reconcilePaymentAuthorized(params: {
  bookingId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  amountPaise: number;
  verifiedVia: "checkout_callback" | "webhook";
}): StoredBookingRow {
  const now = new Date().toISOString();
  return withWriteTransaction((db) => {
    const booking = db
      .prepare("SELECT * FROM bookings WHERE id = ?")
      .get(params.bookingId) as unknown as StoredBookingRow | undefined;
    if (!booking) throw new Error("BOOKING_NOT_FOUND");
    if (params.razorpayOrderId !== booking.razorpay_order_id || params.amountPaise !== booking.amount_due_paise) {
      throw new Error("PAYMENT_MISMATCH");
    }

    const existingAttempt = db
      .prepare("SELECT id, status FROM payment_attempts WHERE razorpay_payment_id = ?")
      .get(params.razorpayPaymentId) as { id: string; status: string } | undefined;

    if (existingAttempt) {
      if (existingAttempt.status !== "CAPTURED" && existingAttempt.status !== "REFUNDED") {
        db.prepare(
          `UPDATE payment_attempts
           SET status = 'AUTHORIZED', updated_at = ?, verified_via = ?
           WHERE id = ?`
        ).run(now, params.verifiedVia, existingAttempt.id);
      }
    } else {
      db.prepare(
        `INSERT INTO payment_attempts (
          id, booking_id, razorpay_order_id, razorpay_payment_id,
          amount_paise, currency, status, verified_via,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'INR', 'AUTHORIZED', ?, ?, ?)`
      ).run(
        randomUUID(),
        booking.id,
        params.razorpayOrderId,
        params.razorpayPaymentId,
        params.amountPaise,
        params.verifiedVia,
        now,
        now
      );
    }

    if (booking.booking_status !== "CONFIRMED" && booking.booking_status !== "REFUNDED") {
      db.prepare(
        `UPDATE bookings
         SET booking_status = 'CAPTURE_PENDING', updated_at = ?
         WHERE id = ?`
      ).run(now, booking.id);
    }

    return db
      .prepare("SELECT * FROM bookings WHERE id = ?")
      .get(booking.id) as unknown as StoredBookingRow;
  });
}

/**
 * Records a FAILED attempt; never downgrades an already CONFIRMED or REFUNDED booking.
 */
export function reconcilePaymentFailed(params: {
  bookingId?: string;
  razorpayOrderId: string;
  razorpayPaymentId?: string;
  amountPaise?: number;
  failureCode?: string | null;
  failureDescription?: string | null;
  verifiedVia: "checkout_callback" | "webhook";
}): StoredBookingRow | null {
  const now = new Date().toISOString();
  return withWriteTransaction((db) => {
    const booking = params.bookingId
      ? (db.prepare("SELECT * FROM bookings WHERE id = ?").get(params.bookingId) as unknown as
          | StoredBookingRow
          | undefined)
      : (db
          .prepare("SELECT * FROM bookings WHERE razorpay_order_id = ?")
          .get(params.razorpayOrderId) as unknown as StoredBookingRow | undefined);

    if (!booking) return null;

    if (params.razorpayPaymentId) {
      const existingAttempt = db
        .prepare("SELECT id, status FROM payment_attempts WHERE razorpay_payment_id = ?")
        .get(params.razorpayPaymentId) as { id: string; status: string } | undefined;

      if (existingAttempt) {
        if (existingAttempt.status !== "CAPTURED" && existingAttempt.status !== "REFUNDED") {
          db.prepare(
            `UPDATE payment_attempts
             SET status = 'FAILED', failure_code = ?, failure_description = ?, updated_at = ?
             WHERE id = ?`
          ).run(
            params.failureCode ?? null,
            params.failureDescription ?? null,
            now,
            existingAttempt.id
          );
        }
      } else {
        db.prepare(
          `INSERT INTO payment_attempts (
            id, booking_id, razorpay_order_id, razorpay_payment_id,
            amount_paise, currency, status, failure_code, failure_description,
            verified_via, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, 'INR', 'FAILED', ?, ?, ?, ?, ?)`
        ).run(
          randomUUID(),
          booking.id,
          params.razorpayOrderId,
          params.razorpayPaymentId,
          params.amountPaise ?? booking.amount_due_paise,
          params.failureCode ?? null,
          params.failureDescription ?? null,
          params.verifiedVia,
          now,
          now
        );
      }
    }

    if (
      booking.booking_status !== "CONFIRMED" &&
      booking.booking_status !== "REFUNDED"
    ) {
      db.prepare(
        `UPDATE bookings
         SET booking_status = 'PAYMENT_FAILED', updated_at = ?
         WHERE id = ?`
      ).run(now, booking.id);
    }

    return db
      .prepare("SELECT * FROM bookings WHERE id = ?")
      .get(booking.id) as unknown as StoredBookingRow;
  });
}

export function reconcilePaymentRefunded(params: {
  razorpayOrderId?: string;
  razorpayPaymentId: string;
}): StoredBookingRow | null {
  const now = new Date().toISOString();
  return withWriteTransaction((db) => {
    const attempt = db
      .prepare("SELECT * FROM payment_attempts WHERE razorpay_payment_id = ?")
      .get(params.razorpayPaymentId) as
      | { id: string; booking_id: string }
      | undefined;

    const booking = attempt
      ? getBookingByIdOrRef(attempt.booking_id)
      : params.razorpayOrderId
        ? (db
            .prepare("SELECT * FROM bookings WHERE razorpay_order_id = ?")
            .get(params.razorpayOrderId) as unknown as StoredBookingRow | undefined)
        : null;

    if (!booking) return null;

    if (attempt) {
      db.prepare(
        `UPDATE payment_attempts SET status = 'REFUNDED', updated_at = ? WHERE id = ?`
      ).run(now, attempt.id);
    }

    db.prepare(
      `UPDATE bookings SET booking_status = 'REFUNDED', updated_at = ? WHERE id = ?`
    ).run(now, booking.id);

    const refunded = db
      .prepare("SELECT * FROM bookings WHERE id = ?")
      .get(booking.id) as unknown as StoredBookingRow;
    void syncBookingPaymentStateToSupabase({ booking: refunded });
    return refunded;
  });
}
