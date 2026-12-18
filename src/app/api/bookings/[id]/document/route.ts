import { NextResponse } from "next/server";
import {
  authorizeBookingAccess,
  extractTokenFromRequest,
} from "@/server/bookingService";
import { getDb } from "@/server/db";
import { sendBookingConfirmationNotification } from "@/server/emailService";
import {
  type BillingDocumentRecord,
  ensureBillingDocumentForPayment,
  readBillingDocumentPdf,
} from "@/server/invoiceService";

async function resolveReceipt(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const token = extractTokenFromRequest(request);
  const booking = authorizeBookingAccess(id, token);

  if (!booking) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized billing document request." },
      { status: 401 }
    );
  }

  if (booking.booking_status !== "CONFIRMED" && booking.booking_status !== "REFUNDED") {
    return NextResponse.json(
      { ok: false, error: "Billing document is available only after payment confirmation." },
      { status: 409 }
    );
  }

  const db = getDb();
  let doc = db
    .prepare(
      `SELECT * FROM billing_documents
       WHERE booking_id = ?
       ORDER BY issued_at DESC
       LIMIT 1`
    )
    .get(booking.id) as unknown as BillingDocumentRecord | undefined;

  if (!doc) {
    const attempt = db
      .prepare(
        `SELECT razorpay_payment_id, amount_paise
         FROM payment_attempts
         WHERE booking_id = ? AND status IN ('CAPTURED', 'REFUNDED')
         ORDER BY updated_at DESC
         LIMIT 1`
      )
      .get(booking.id) as
      | { razorpay_payment_id: string | null; amount_paise: number }
      | undefined;

    if (!attempt?.razorpay_payment_id) {
      return NextResponse.json(
        { ok: false, error: "Payment record is pending reconciliation." },
        { status: 404 }
      );
    }

    doc = await ensureBillingDocumentForPayment(
      booking,
      attempt.razorpay_payment_id,
      attempt.amount_paise
    );
  }

  return { booking, doc };
}

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  const result = await resolveReceipt(request, context);
  if (result instanceof NextResponse) return result;
  const { booking, doc } = result;
  // A persisted receipt row can outlive its file (e.g. after restoring a backup).
  const pdfBuffer = await readBillingDocumentPdf(doc).catch(async () => {
    const restored = await ensureBillingDocumentForPayment(booking, doc.payment_id, doc.amount_paise);
    return readBillingDocumentPdf(restored);
  });
  const filename = `${doc.document_number}.pdf`;

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

// Retry a failed delivery only to the address on the verified booking.
// No browser-supplied recipient or payment data is accepted here.
export async function POST(request: Request, context: Context) {
  const result = await resolveReceipt(request, context);
  if (result instanceof NextResponse) return result;
  const { booking, doc } = result;
  if (booking.booking_status !== "CONFIRMED") {
    return NextResponse.json({ ok: false }, { status: 409 });
  }
  const receipt = await ensureBillingDocumentForPayment(booking, doc.payment_id, doc.amount_paise);
  const { status } = await sendBookingConfirmationNotification(booking, receipt);
  const sent = status === "SENT";
  return NextResponse.json({ ok: sent, notificationStatus: status }, {
    status: sent ? 200 : status === "PENDING" ? 202 : 503, headers: { "Cache-Control": "no-store" },
  });
}
