import { randomUUID } from "node:crypto";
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
  doc: BillingDocumentRecord | null
) {
  const offer = parseOfferSnapshot(booking);
  const amountPaid = formatInrFromPaise(booking.amount_paid_paise);
  const isTest = booking.payment_mode === "test";
  const subjectPrefix = isTest ? "[TEST MODE] " : "";
  const subject = `${subjectPrefix}Your GTC pre-booking confirmation (${booking.booking_reference})`;

  const confirmedTime = booking.confirmed_at || booking.updated_at;
  const senderDisplay =
    process.env.GMAIL_FROM?.trim() ||
    process.env.GMAIL_USER?.trim() ||
    "gujarattimecompany@gmail.com";

  const support = offer.supportEmail.includes("@") ? offer.supportEmail : senderDisplay;
  const delivery = offer.deliveryEstimate.startsWith("PENDING_") ? "To be announced" : offer.deliveryEstimate;
  const text = [
    `Thank you, ${booking.first_name}.`,
    "",
    "YOUR GTC WATCH IS PRE-BOOKED.",
    isTest
      ? "Mode: TEST MODE (No live commercial charge; demonstration receipt only)"
      : "Mode: Confirmed Pre-Booking",
    "",
    "--- PRE-BOOKING TRANSCRIPT ---",
    `Booking Reference : ${booking.booking_reference}`,
    `Receipt Number    : ${doc?.document_number ?? "Pending"}`,
    `Amount Paid       : ${amountPaid} (INR)`,
    `Customer Name     : ${booking.first_name}`,
    `Email             : ${booking.email}`,
    `Phone             : ${booking.phone}`,
    `Confirmed At      : ${confirmedTime}`,
    `Item              : ${offer.productDescription}`,
    "",
    "--- SHIPMENT & BILLING DETAILS ---",
    `Address           : ${booking.address_line1}`,
    `City              : ${booking.city}`,
    `State             : ${booking.address_state}`,
    `PIN / Postal Code : ${booking.postal_code}`,
    `Delivery Estimate : ${delivery}`,
    "",
    "Note: The complete GTC watch design remains unrevealed until launch.",
    `Questions or support: ${support}`,
    "Gujarat Time Watch Company, Surat, India",
  ].join("\n");

  const html = `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; background:#0b0e18; color:#f4f1ea; padding:32px 20px;">
    <div style="max-width:600px; margin:0 auto; background:#111523; border:1px solid rgba(199,166,123,0.35); border-radius:12px; padding:28px;">
      <p style="margin:0 0 8px; font-size:12px; letter-spacing:0.18em; text-transform:uppercase; color:#c7a67b;">
        GTC · Gujarat Time Watch Company${isTest ? " · TEST MODE" : ""}
      </p>
      <h1 style="margin:0 0 12px; font-size:26px; line-height:1.25; color:#f4f1ea; font-weight:600;">
        Your watch is pre-booked, ${escapeHtml(booking.first_name)}.
      </h1>
      <p style="margin:0 0 22px; font-size:14px; line-height:1.6; color:#c2beb6;">
        We’ve confirmed your payment. Keep the booking reference below for your records.
      </p>

      <div style="background:#171c2e; border:1px solid rgba(244,241,234,0.12); border-radius:8px; padding:16px; margin-bottom:18px;">
        <p style="margin:0 0 10px; font-size:11px; letter-spacing:0.14em; text-transform:uppercase; color:#c7a67b;">
          Pre-Booking Transcript
        </p>
        <table style="width:100%; border-collapse:collapse; font-size:13px; color:#e2ded6;">
          <tr><td style="padding:4px 0; color:#8b8d9c;">Booking Reference</td><td style="padding:4px 0; text-align:right; font-family:monospace; color:#f4f1ea;">${escapeHtml(booking.booking_reference)}</td></tr>
          <tr><td style="padding:4px 0; color:#8b8d9c;">Receipt Number</td><td style="padding:4px 0; text-align:right; font-family:monospace;">${escapeHtml(doc?.document_number ?? "Pending")}</td></tr>
          <tr><td style="padding:4px 0; color:#8b8d9c;">Amount Paid</td><td style="padding:4px 0; text-align:right; font-weight:600; color:#f4f1ea;">${escapeHtml(amountPaid)}</td></tr>
          <tr><td style="padding:4px 0; color:#8b8d9c;">Name</td><td style="padding:4px 0; text-align:right;">${escapeHtml(booking.first_name)}</td></tr>
          <tr><td style="padding:4px 0; color:#8b8d9c;">Email &amp; Phone</td><td style="padding:4px 0; text-align:right;">${escapeHtml(booking.email)} · ${escapeHtml(booking.phone)}</td></tr>
          <tr><td style="padding:4px 0; color:#8b8d9c;">Confirmed At</td><td style="padding:4px 0; text-align:right;">${escapeHtml(confirmedTime)}</td></tr>
        </table>
      </div>

      <div style="background:#171c2e; border:1px solid rgba(244,241,234,0.12); border-radius:8px; padding:16px; margin-bottom:20px;">
        <p style="margin:0 0 10px; font-size:11px; letter-spacing:0.14em; text-transform:uppercase; color:#c7a67b;">
          Shipment &amp; Billing Details
        </p>
        <p style="margin:0 0 6px; font-size:13px; line-height:1.55; color:#f4f1ea;">
          ${escapeHtml(booking.address_line1)}<br/>
          ${escapeHtml(booking.city)}, ${escapeHtml(booking.address_state)} — ${escapeHtml(booking.postal_code)}
        </p>
        <p style="margin:8px 0 0; font-size:12px; color:#8b8d9c;">
          Delivery estimate: ${escapeHtml(delivery)}
        </p>
      </div>

      <p style="margin:0; font-size:12px; line-height:1.6; color:#8b8d9c;">
        The complete GTC timepiece design remains unrevealed until official launch. For any updates, reply to <a href="mailto:${escapeHtml(support)}" style="color:#c7a67b;">${escapeHtml(support)}</a>.
      </p>
    </div>
  </div>`;

  return { subject, text, html, senderDisplay };
}

/**
 * Sends a transactional pre-booking confirmation + transcript + shipment email
 * via Gmail SMTP (`GMAIL_USER` + `GMAIL_APP_PASSWORD`) or `EMAIL_WEBHOOK_URL`.
 * Deduplicates by `dedup_key` and never embeds unreleased watch images.
 */
const deliveries = new Map<string, Promise<NotificationResult>>();

export function sendBookingConfirmationNotification(
  booking: StoredBookingRow,
  doc: BillingDocumentRecord | null
): Promise<NotificationResult> {
  // A webhook and checkout callback can confirm the same payment concurrently.
  const pending = deliveries.get(booking.id);
  if (pending) return pending;
  const delivery = deliverConfirmation(booking, doc).finally(() => deliveries.delete(booking.id));
  deliveries.set(booking.id, delivery);
  return delivery;
}

async function deliverConfirmation(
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

  const gmailUser = process.env.GMAIL_USER?.trim();
  const gmailPass = process.env.GMAIL_APP_PASSWORD?.trim();
  const webhookUrl = process.env.EMAIL_WEBHOOK_URL?.trim();

  if (!(gmailUser && gmailPass) && !webhookUrl) {
    withWriteTransaction((db) => {
      db.prepare(
        `UPDATE notifications
         SET status = 'SKIPPED_NOT_CONFIGURED',
             attempts = attempts + 1,
             last_error = 'Configure GMAIL_USER + GMAIL_APP_PASSWORD or EMAIL_WEBHOOK_URL.'
         WHERE id = ?`
      ).run(existing.id);
    });
    return { status: "SKIPPED_NOT_CONFIGURED" };
  }

  const { subject, text, html, senderDisplay } = buildBookingEmailContent(
    booking,
    doc
  );

  // 1. Primary path: Gmail SMTP via Nodemailer
  if (gmailUser && gmailPass) {
    try {
      const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
          user: gmailUser,
          pass: gmailPass,
        },
      });

      const attachments: Array<{
        filename: string;
        content: Buffer;
        contentType: string;
      }> = [];

      if (doc) {
        try {
          const pdfBuf = await readBillingDocumentPdf(doc);
          attachments.push({
            filename: `${doc.document_number}.pdf`,
            content: pdfBuf,
            contentType: "application/pdf",
          });
        } catch (pdfErr) {
          console.warn("[GTC] Unable to attach PDF to confirmation email:", pdfErr);
        }
      }

      const fromHeader = `GTC — Gujarat Time Watch Company <${senderDisplay}>`;
      await transporter.sendMail({
        from: fromHeader,
        to: booking.email,
        replyTo: senderDisplay,
        subject,
        text,
        html,
        attachments,
      });

      // Send concise separate admin alert to configured ADMIN_EMAILS (never exposes customer's email list to recipients)
      const adminList = parseAdminEmails().filter(
        (addr) => addr.toLowerCase() !== booking.email.toLowerCase()
      );
      if (adminList.length > 0) {
        await transporter
          .sendMail({
            from: fromHeader,
            to: adminList.join(", "),
            subject: `[Admin Alert] ${subject}`,
            text: `New pre-booking confirmed (${booking.booking_reference}) for ${booking.first_name} (${booking.email}, ${booking.phone}).\n\n${text}`,
            attachments,
          })
          .catch((adminErr) =>
            console.warn("[GTC] Admin notification email failed:", adminErr)
          );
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
      const msg = err instanceof Error ? err.message : "Gmail SMTP delivery failed";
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

  // 2. Fallback path: EMAIL_WEBHOOK_URL
  try {
    const response = await fetch(webhookUrl as string, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: process.env.EMAIL_WEBHOOK_SECRET?.trim() || undefined,
        from: senderDisplay,
        to: booking.email,
        subject,
        text,
        html,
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
