import PDFDocument from "pdfkit";
import type { Offer } from "@/lib/checkout";
import { db, findBooking, type Booking } from "./store";

function receipt(booking: Booking, serial: number, issued: number) {
  const offer: Offer = JSON.parse(booking.offer);
  const amount = (value: number) => "INR " + (value / 100).toFixed(2);
  const date = (value: number) => new Date(value).toISOString().slice(0, 19).replace("T", " ") + " UTC";
  const deposit = offer.type === "advance_deposit";
  const pdf = new PDFDocument({ size: "A4", margin: 48, info: { Title: "GTC TEST receipt" } });
  const result = new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    pdf.on("data", chunk => chunks.push(chunk));
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);
  });

  pdf.rect(0, 0, 596, 96).fill("#15192a");
  pdf.fillColor("#f6dbad").font("Times-Roman").fontSize(31).text("GTC", 48, 32);
  pdf.font("Helvetica-Bold").fontSize(12).text("TEST ONLY   /   NO REAL FUNDS", 275, 42, { align: "right" });
  pdf.fillColor("#202339").font("Times-Roman").fontSize(26)
    .text(deposit ? "Test advance payment receipt" : "Test payment receipt", 48, 126);
  pdf.font("Helvetica").fontSize(10).moveDown()
    .text("TEST-" + String(serial).padStart(6, "0") + "   /   Issued " + date(issued))
    .text(offer.merchant).text(offer.address).text(offer.support).moveDown()
    .text("Booking " + booking.ref).text("Payment " + booking.payment_id)
    .text("Capture verified " + date(booking.captured_at!)).moveDown()
    .text(offer.description + "   /   Quantity " + offer.quantity).moveDown();
  const rows: [string, number][] = [
    ["Subtotal", offer.subtotal], ["Tax", offer.tax], ["Shipping", offer.shipping],
    ["Total", offer.total], [deposit ? "Deposit paid" : "Paid", offer.due],
    ["Balance", offer.total - offer.due],
  ];
  for (const [label, value] of rows) {
    const y = pdf.y;
    pdf.moveTo(48, y).lineTo(547, y).strokeColor("#ded5c8").stroke();
    pdf.text(label, 48, y + 8).text(amount(value), 300, y + 8, { align: "right" });
    pdf.x = 48;
    pdf.moveDown(0.6);
  }
  pdf.moveDown().text(offer.taxDetails).text(offer.balanceTerms).text(offer.delivery)
    .text("Cancellation and refunds: " + offer.cancellation)
    .text("Terms " + offer.termsVersion + " - " + offer.terms)
    .moveDown().font("Helvetica-Bold").text("Test document. No tax invoice or payment request.");
  pdf.end();
  return result;
}

// The unique document row is committed with capture. A lease allows recovery
// after a worker exits without generating a second serial or second email.
export async function processDocument(ref: string) {
  const booking = findBooking("ref", ref);
  if (!booking?.payment_id) return;
  const sql = db();
  const now = Date.now();
  const job = sql.prepare(`UPDATE documents SET lease=? WHERE booking=? AND lease<=?
    AND (pdf IS NULL OR delivery='queued') RETURNING serial,issued,pdf`).get(now + 60000, ref, now);
  if (!job) return;
  try {
    let bytes = job.pdf as Uint8Array | null;
    if (!bytes) {
      bytes = await receipt(booking, Number(job.serial), Number(job.issued));
      sql.prepare("UPDATE documents SET pdf=? WHERE booking=? AND pdf IS NULL").run(bytes, ref);
    }

    const key = process.env.RESEND_TEST_API_KEY;
    if (!key) {
      sql.prepare("UPDATE documents SET delivery='off' WHERE booking=?").run(ref);
      return;
    }
    // Sandbox sink only. Resend deduplicates keys for 24 hours.
    if (now - Number(job.issued) >= 86400000) {
      sql.prepare("UPDATE documents SET delivery='review' WHERE booking=?").run(ref);
      return;
    }
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: "Bearer " + key, "Content-Type": "application/json",
        "Idempotency-Key": "test-receipt-" + ref,
      },
      body: JSON.stringify({
        from: "GTC Test <onboarding@resend.dev>", to: ["delivered@resend.dev"],
        subject: "GTC test receipt " + ref, text: "Your test payment receipt is attached.",
        attachments: [{ filename: "GTC-test-receipt.pdf", content: Buffer.from(bytes).toString("base64") }],
      }),
    });
    if (!response.ok || !(await response.json()).id) throw new Error("Test delivery pending");
    sql.prepare("UPDATE documents SET delivery='sent' WHERE booking=?").run(ref);
  } catch {
    // Retry through maintenance after the lease expires. Never reopen checkout.
    console.warn("[GTC] Test document or delivery pending.");
  }
}
