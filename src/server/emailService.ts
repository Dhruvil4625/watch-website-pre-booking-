import { randomUUID } from "node:crypto";
import { withWriteTransaction } from "@/server/db";
import type { StoredBookingRow } from "@/server/bookingService";
import type { BillingDocumentRecord } from "@/server/invoiceService";
import { formatInrFromPaise } from "@/lib/validation";

export interface NotificationResult {
  status: "PENDING" | "SENT" | "SKIPPED_NOT_CONFIGURED" | "FAILED";
  error?: string;
}

/**
 * Sends a transactional confirmation notification via configured EMAIL_WEBHOOK_URL
 * (or records SKIPPED_NOT_CONFIGURED when no mail transport is set up).
 * Never duplicates sent notifications for the same dedup_key and never embeds
 * an unreleased full watch image.
 */
export async function sendBookingConfirmationNotification(
  booking: StoredBookingRow,
  doc: BillingDocumentRecord | null
): Promise<NotificationResult> {
  const dedupKey = `email:confirmed:${booking.id}`;
  const now = new Date().toISOString();

  const existing = withWriteTransaction((db) => {
    const row = db
      .prepare("SELECT id, status, attempts FROM notifications WHERE dedup_key = ?")
      .get(dedupKey) as { id: string; status: string; attempts: number } | undefined;
    if (row && row.status === "SENT") {
      return { alreadySent: true, id: row.id };
    }
    if (!row) {
      const id = randomUUID();
      db.prepare(
        `INSERT INTO notifications (
          id, booking_id, dedup_key, channel, recipient_email, status, attempts, created_at
        ) VALUES (?, ?, ?, 'email', ?, 'PENDING', 0, ?)`
      ).run(id, booking.id, dedupKey, booking.email, now);
      return { alreadySent: false, id };
    }
    return { alreadySent: false, id: row.id };
  });

  if (existing.alreadySent) {
    return { status: "SENT" };
  }

  const webhookUrl = process.env.EMAIL_WEBHOOK_URL?.trim();
  const smtpHost = process.env.SMTP_HOST?.trim();

  if (!webhookUrl && !smtpHost) {
    withWriteTransaction((db) => {
      db.prepare(
        `UPDATE notifications
         SET status = 'SKIPPED_NOT_CONFIGURED',
             attempts = attempts + 1,
             last_error = 'No transactional email provider (EMAIL_WEBHOOK_URL or SMTP_HOST) is configured.'
         WHERE id = ?`
      ).run(existing.id);
    });
    return { status: "SKIPPED_NOT_CONFIGURED" };
  }

  if (webhookUrl) {
    try {
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          secret: process.env.EMAIL_WEBHOOK_SECRET?.trim() || undefined,
          to: booking.email,
          subject: `${
            booking.payment_mode === "test" ? "[TEST MODE] " : ""
          }GTC Pre-Booking Confirmed (${booking.booking_reference})`,
          text: [
            `Thank you, ${booking.first_name}.`,
            `Your GTC pre-booking (${booking.booking_reference}) payment of ${formatInrFromPaise(
              booking.amount_paid_paise
            )} has been verified.`,
            doc ? `Billing Receipt: ${doc.document_number}` : "",
            "Note: The complete GTC watch design remains unrevealed.",
          ]
            .filter(Boolean)
            .join("\n"),
        }),
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error(`Email webhook returned HTTP ${response.status}`);
      }

      withWriteTransaction((db) => {
        db.prepare(
          `UPDATE notifications
           SET status = 'SENT', attempts = attempts + 1, last_error = NULL, sent_at = ?
           WHERE id = ?`
        ).run(new Date().toISOString(), existing.id);
      });
      return { status: "SENT" };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Email dispatch failed";
      withWriteTransaction((db) => {
        db.prepare(
          `UPDATE notifications
           SET status = 'FAILED', attempts = attempts + 1, last_error = ?
           WHERE id = ?`
        ).run(msg, existing.id);
      });
      return { status: "FAILED", error: msg };
    }
  }

  // SMTP env set without webhook relay: mark skipped/pending safely rather than claiming sent.
  withWriteTransaction((db) => {
    db.prepare(
      `UPDATE notifications
       SET status = 'SKIPPED_NOT_CONFIGURED',
           attempts = attempts + 1,
           last_error = 'Configure EMAIL_WEBHOOK_URL for HTTPS transactional email dispatch.'
       WHERE id = ?`
    ).run(existing.id);
  });
  return { status: "SKIPPED_NOT_CONFIGURED" };
}
