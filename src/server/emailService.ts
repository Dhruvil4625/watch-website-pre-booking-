import { randomUUID } from "node:crypto";
import { receiptTransport } from "@/server/mailConfig";
import nodemailer from "nodemailer";
import { withWriteTransaction } from "@/server/db";
import {
  parseOfferSnapshot,
  type StoredBookingRow,
} from "@/server/bookingService";
import {
  readBillingDocumentPdf,
  type BillingDocumentRecord,
} from "@/server/invoiceService";
import { formatInrFromPaise } from "@/lib/validation";

export interface NotificationResult {
  status: "PENDING" | "SENT" | "SKIPPED_NOT_CONFIGURED" | "FAILED";
  error?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function parseAdminEmails(): string[] {
  const raw = process.env.ADMIN_EMAILS?.trim();
  if (!raw) return [];
  const seen = new Set<string>();
  const list: string[] = [];
  for (const part of raw.split(",")) {
    const email = part.trim();
    if (!email || !email.includes("@")) continue;
    const key = email.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      list.push(email);
    }
  }
  return list;
}

function buildBookingEmailContent(
  booking: StoredBookingRow,
  doc: BillingDocumentRecord
) {
  const offer = parseOfferSnapshot(booking);
  const amountPaid = formatInrFromPaise(booking.amount_paid_paise);
  const isTest = booking.payment_mode === "test";
  const subjectPrefix = isTest ? "[TEST MODE] " : "";
  const subject = `${subjectPrefix}GTC deposit receipt · ${booking.booking_reference}`;
  const confirmedTime = booking.confirmed_at || booking.updated_at;
  const support = offer.supportEmail.includes("@") ? offer.supportEmail : "";
  const balance = offer.fullPricePaise ? formatInrFromPaise(offer.fullPricePaise - booking.amount_paid_paise) : "";
  const delivery = offer.deliveryEstimate.startsWith("PENDING_") ? "To be announced" : offer.deliveryEstimate;
  const title = isTest ? "Test booking confirmed" : "Your watch is pre-booked";
  const message = isTest
    ? "This is a test. No money was charged and no watch was reserved."
    : "We received your deposit. Your PDF receipt is attached.";
  const text = [
    `${title}, ${booking.first_name}.`, message, "",
    `Booking reference    ${booking.booking_reference}`,
    `Receipt number       ${doc.document_number}`,
    `Deposit              ${amountPaid}`,
    ...(balance ? [`Remaining balance    ${balance}`] : []),
    `Confirmed            ${confirmedTime}`,
    `Watch                ${offer.productDescription}`,
    `Estimated delivery   ${delivery}`,
    ...(support ? [`Contact              ${support}`] : []),
    "Gujarat Time Watch Company, Surat, India",
  ].join("\n");

  const html = `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; background:#0b0e18; color:#f4f1ea; padding:32px 20px;">
    <div style="max-width:600px; margin:0 auto; background:#111523; border:1px solid rgba(199,166,123,0.35); border-radius:12px; padding:28px;">
      <p style="margin:0 0 8px; font-size:12px; letter-spacing:0.18em; text-transform:uppercase; color:#c7a67b;">
        GTC · Gujarat Time Watch Company${isTest ? " · TEST MODE" : ""}
      </p>
      <h1 style="margin:0 0 12px; font-size:26px; line-height:1.25; color:#f4f1ea; font-weight:600;">
        ${title}, ${escapeHtml(booking.first_name)}.
      </h1>
      <p style="margin:0 0 22px; font-size:14px; line-height:1.6; color:#c2beb6;">
        ${message}
      </p>

      <div style="background:#171c2e; border:1px solid rgba(244,241,234,0.12); border-radius:8px; padding:16px; margin-bottom:18px;">
        <p style="margin:0 0 10px; font-size:11px; letter-spacing:0.14em; text-transform:uppercase; color:#c7a67b;">
          Deposit receipt
        </p>
        <table style="width:100%; border-collapse:collapse; font-size:13px; color:#e2ded6;">
          <tr><td style="padding:4px 0; color:#bcbeca;">Booking Reference</td><td style="padding:4px 0; text-align:right; font-family:monospace; color:#f4f1ea;">${escapeHtml(booking.booking_reference)}</td></tr>
          <tr><td style="padding:4px 0; color:#bcbeca;">Receipt Number</td><td style="padding:4px 0; text-align:right; font-family:monospace;">${escapeHtml(doc.document_number)}</td></tr>
          <tr><td style="padding:4px 0; color:#bcbeca;">Amount Paid</td><td style="padding:4px 0; text-align:right; font-weight:600; color:#f4f1ea;">${escapeHtml(amountPaid)}</td></tr>
          ${balance ? `<tr><td style="padding:4px 0;color:#c2beb6">Remaining balance</td><td style="text-align:right">${escapeHtml(balance)}</td></tr>` : ""}
          <tr><td style="padding:4px 0; color:#bcbeca;">Confirmed At</td><td style="padding:4px 0; text-align:right;">${escapeHtml(confirmedTime)}</td></tr>
        </table>
      </div>

      <p style="font-size:14px;color:#e2ded6">Estimated delivery · ${escapeHtml(delivery)}</p>
      ${support ? `<p style="font-size:14px;color:#e2ded6">Questions? <a href="mailto:${escapeHtml(support)}" style="color:#f3d5aa">${escapeHtml(support)}</a></p>` : ""}
    </div>
  </div>`;

  return { subject, text, html };
}
// Claim delivery in SQLite. Callbacks, webhooks and a customer's retry can
// overlap, including in separate route workers. Expire abandoned claims.
export async function sendBookingConfirmationNotification(
  booking: StoredBookingRow, doc: BillingDocumentRecord
): Promise<NotificationResult> {
  if (booking.booking_status !== "CONFIRMED" || doc.booking_id !== booking.id ||
      doc.amount_paise !== booking.amount_paid_paise) throw new Error("RECEIPT_MISMATCH");
  const dedupKey = `email:confirmed:${booking.id}`;
  const now = new Date().toISOString();
  const leaseExpiry = new Date(Date.now() - 120_000).toISOString();
  const claim = withWriteTransaction(db => {
    const current = db.prepare("SELECT booking_status, email FROM bookings WHERE id = ?").get(booking.id);
    if (current?.booking_status !== "CONFIRMED" || current.email !== booking.email) throw new Error("STATUS_CHANGED");
    const row = db.prepare(`INSERT INTO notifications
      (id, booking_id, dedup_key, channel, recipient_email, status, attempts, created_at, attempt_at)
      VALUES (?, ?, ?, 'email', ?, 'PENDING', 1, ?, ?)
      ON CONFLICT(dedup_key) DO UPDATE SET status='PENDING', attempts=attempts+1, attempt_at=excluded.attempt_at
      WHERE status != 'SENT' AND (status != 'PENDING' OR attempt_at IS NULL OR attempt_at < ?)
      RETURNING id, attempts`).get(randomUUID(), booking.id, dedupKey, booking.email, now, now, leaseExpiry);
    if (row) return { id: row.id, attempts: row.attempts };
    const existing = db.prepare("SELECT status FROM notifications WHERE dedup_key=?").get(dedupKey);
    return { status: existing?.status === "SENT" ? "SENT" as const : "PENDING" as const };
  });
  if (!claim.id) return { status: claim.status ?? "PENDING" };

  function finish(status: NotificationResult["status"], error?: string): NotificationResult {
    withWriteTransaction(db => db.prepare(`UPDATE notifications SET status=?, last_error=?, sent_at=?
      WHERE id=? AND attempts=?`).run(status, error ?? null, status === "SENT" ? new Date().toISOString() : null,
      claim.id!, claim.attempts!));
    return { status, error };
  }

  const transport = receiptTransport();
  if (!transport) return finish("SKIPPED_NOT_CONFIGURED", "No receipt delivery provider configured.");
  try {
    const { subject, text, html } = buildBookingEmailContent(booking, doc);
    const content = await readBillingDocumentPdf(doc);
    if (!content.subarray(0, 5).equals(Buffer.from("%PDF-"))) throw new Error("PDF unavailable");
    const filename = `${doc.document_number}.pdf`;
    const contentType = "application/pdf";
    if (transport.kind === "smtp") {
      const client = nodemailer.createTransport({
        ...transport.options, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 15000,
      });
      const from = { name: "Gujarat Time Watch Company", address: transport.from };
      const sent = await client.sendMail({
        from, to: booking.email, subject, text, html, attachments: [{ filename, content, contentType }],
      });
      if (!sent.accepted?.length || sent.rejected?.length) throw new Error("Recipient not accepted");
      const result = finish("SENT");
      const admins = parseAdminEmails().filter(addr => addr.toLowerCase() !== booking.email.toLowerCase());
      if (admins.length) {
        await client.sendMail({
          from, bcc: admins, subject: `[Admin Alert] ${subject}`,
          text: `Booking ${booking.booking_reference} confirmed. View the order in the private booking system.`,
        }).catch(() => console.warn("[GTC] Admin notification failed."));
      }
      return result;
    }
    const response = await fetch(transport.url, {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(12000),
      headers: { "Content-Type": "application/json", "Idempotency-Key": dedupKey },
      body: JSON.stringify({
        secret: transport.secret, from: transport.from, to: booking.email, subject, text, html,
        attachments: [{ filename, contentType, contentBase64: content.toString("base64") }],
      }),
    });
    if (!response.ok) throw new Error("Receipt provider rejected request");
    return finish("SENT");
  } catch {
    return finish("FAILED", "Could not deliver the PDF receipt.");
  }
}
