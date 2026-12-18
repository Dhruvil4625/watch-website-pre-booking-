import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import PDFDocument from "pdfkit";
import { withWriteTransaction } from "@/server/db";
import type { StoredBookingRow } from "@/server/bookingService";
import { parseOfferSnapshot } from "@/server/bookingService";
import type { BillingDocumentType } from "@/types/reservation";

export interface BillingDocumentRecord {
  id: string;
  booking_id: string;
  payment_id: string;
  document_number: string;
  document_type: BillingDocumentType;
  is_test_document: number;
  amount_paise: number;
  currency: string;
  billing_snapshot_json: string;
  storage_rel_path: string;
  issued_at: string;
}

function getInvoiceStorageRoot(): string {
  const configured = process.env.INVOICE_STORAGE_DIR?.trim();
  if (configured) {
    return path.isAbsolute(configured)
      ? configured
      : path.join(/*turbopackIgnore: true*/ process.cwd(), configured);
  }
  return path.join(process.cwd(), ".data", "invoices");
}

function formatInrPlain(paise: number): string {
  return `INR ${(paise / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

async function renderReceiptPdfBytes(params: {
  booking: StoredBookingRow;
  paymentId: string;
  documentNumber: string;
  documentType: BillingDocumentType;
  isTestDocument: boolean;
  amountPaise: number;
  issuedAt: string;
}): Promise<Uint8Array> {
  const offer = parseOfferSnapshot(params.booking);
  const b = params.booking;
  const doc = new PDFDocument({ size: "A4", margin: 46, info: { Title: params.documentNumber } });
  const bytes = new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", chunk => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  for (const script of ["", "Gujarati", "Devanagari"]) {
    doc.registerFont(script || "Latin", path.join(process.cwd(), "assets/fonts", `NotoSans${script}-Regular.ttf`));
  }

  // Keep combining marks in the same shaping run. PDFKit wraps long terms across pages.
  function line(text: string, size = 10, color = "#1a273d") {
    const runs = text.match(/[\u0a80-\u0aff]+|[\u0900-\u097f]+|[^\u0a80-\u0aff\u0900-\u097f]+/gu) ?? [];
    doc.fillColor(color).fontSize(size);
    runs.forEach((run, i) => {
      const font = /[\u0a80-\u0aff]/u.test(run) ? "Gujarati" : /[\u0900-\u097f]/u.test(run) ? "Devanagari" : "Latin";
      if (font !== "Latin") doc.markContent("Span", { actual: run });
      doc.font(font).text(run, { continued: i < runs.length - 1, lineGap: 2 });
      if (font !== "Latin") doc.endMarkedContent();
    });
  }
  function heading(text: string) {
    doc.moveDown(0.65);
    line(text, 9, "#825529");
    doc.moveDown(0.2);
  }
  function approved(value: string) {
    return !value || /PENDING_FOUNDER_APPROVAL/.test(value) ? "To be announced" : value;
  }
  line("GTC    /    Gujarat Time Watch Company", 16);
  if (params.isTestDocument) line("TEST MODE    /    NO LIVE CHARGE    /    NON-TAX DOCUMENT", 10, "#904410");
  heading(params.documentType === "PREORDER_RECEIPT" ? "PRE-ORDER RECEIPT" : "ADVANCE PAYMENT RECEIPT");
  line(params.documentNumber, 14);
  line(`Issued ${params.issuedAt}   •   Booking ${b.booking_reference}`);
  line(`Razorpay payment ${params.paymentId}`);
  heading("MERCHANT");
  line(approved(offer.legalMerchantName));
  line(approved(offer.merchantAddress));
  if (offer.gstin) line(`GSTIN ${offer.gstin}`);
  heading("CUSTOMER    /    DELIVERY IN INDIA");
  line(b.first_name, 12);
  line(`${b.address_line1}, ${b.city}, ${b.address_state} ${b.postal_code}`);
  line(`${b.email}   •   ${b.phone}`);
  heading("PAYMENT RECEIVED");
  line(`${offer.quantity} × ${offer.productDescription}`);
  if (offer.hsnCode) line(`HSN ${offer.hsnCode}`);
  line(formatInrPlain(params.amountPaise), 15);
  if (offer.fullPricePaise) {
    line(`Total ${formatInrPlain(offer.fullPricePaise)}    /    Balance ${formatInrPlain(offer.fullPricePaise - params.amountPaise)}`);
  }
  if (offer.bookingType === "advance_deposit") line(approved(offer.remainingBalanceTerms));
  line(`Tax • ${approved(offer.taxConfiguration)}`);
  line(`Shipping • ${approved(offer.shippingConfiguration)}`);
  heading("DELIVERY AND CANCELLATION");
  line(approved(offer.deliveryEstimate));
  line(approved(offer.refundCancellationPolicy));
  heading("SUPPORT");
  line(`${approved(offer.supportEmail)}    /    Terms ${offer.termsVersion}`);
  doc.end();
  return bytes;
}

/**
 * Idempotently creates exactly one billing document per captured payment ID,
 * writes the PDF privately outside `public/`, and inserts the DB record atomically.
 */
export async function ensureBillingDocumentForPayment(
  booking: StoredBookingRow,
  paymentId: string,
  amountPaise: number
): Promise<BillingDocumentRecord> {
  const offer = parseOfferSnapshot(booking);
  const isTest = booking.payment_mode === "test";
  const docType: BillingDocumentType =
    offer.bookingType === "full_preorder"
      ? "PREORDER_RECEIPT"
      : "ADVANCE_PAYMENT_RECEIPT";
  const seriesKey = isTest ? "TEST_RCPT" : "LIVE_RCPT";
  const issuedAt = new Date().toISOString();

  // Allocate or return existing record in DB first
  const docRecord = withWriteTransaction((db) => {
    const existing = db
      .prepare("SELECT * FROM billing_documents WHERE payment_id = ?")
      .get(paymentId) as unknown as BillingDocumentRecord | undefined;
    if (existing) {
      if (existing.booking_id !== booking.id || existing.amount_paise !== amountPaise) {
        throw new Error("RECEIPT_MISMATCH");
      }
      return existing;
    }

    db.prepare(
      `INSERT INTO document_sequences (series_key, next_seq)
       VALUES (?, 1)
       ON CONFLICT(series_key) DO NOTHING`
    ).run(seriesKey);

    const seqRow = db
      .prepare("SELECT next_seq FROM document_sequences WHERE series_key = ?")
      .get(seriesKey) as { next_seq: number };
    const seq = seqRow.next_seq;
    db.prepare(
      "UPDATE document_sequences SET next_seq = ? WHERE series_key = ?"
    ).run(seq + 1, seriesKey);

    const padded = String(seq).padStart(6, "0");
    const docNumber = isTest
      ? `GTC-TEST-RCPT-${issuedAt.slice(0, 4)}-${padded}`
      : `GTC-RCPT-${issuedAt.slice(0, 4)}-${padded}`;
    const relPath = `${docNumber}.pdf`;
    const docId = randomUUID();

    const snapshot = {
      bookingReference: booking.booking_reference,
      paymentId,
      customerName: booking.first_name,
      city: booking.city,
      state: booking.address_state,
      postalCode: booking.postal_code,
      amountPaise,
      currency: "INR",
      legalMerchantName: offer.legalMerchantName,
      isTestDocument: isTest,
    };

    db.prepare(
      `INSERT INTO billing_documents (
        id, booking_id, payment_id, document_number, document_type,
        is_test_document, amount_paise, currency, billing_snapshot_json,
        storage_rel_path, issued_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'INR', ?, ?, ?)`
    ).run(
      docId,
      booking.id,
      paymentId,
      docNumber,
      docType,
      isTest ? 1 : 0,
      amountPaise,
      JSON.stringify(snapshot),
      relPath,
      issuedAt
    );

    return db
      .prepare("SELECT * FROM billing_documents WHERE id = ?")
      .get(docId) as unknown as BillingDocumentRecord;
  });

  const storageRoot = getInvoiceStorageRoot();
  await mkdir(storageRoot, { recursive: true });
  const safeFile = path.basename(docRecord.storage_rel_path);
  const fullPath = path.join(/*turbopackIgnore: true*/ storageRoot, safeFile);

  try {
    await readFile(/*turbopackIgnore: true*/ fullPath);
    return docRecord;
  } catch {
    const pdfBytes = await renderReceiptPdfBytes({
      booking,
      paymentId,
      documentNumber: docRecord.document_number,
      documentType: docRecord.document_type,
      isTestDocument: docRecord.is_test_document === 1,
      amountPaise: docRecord.amount_paise,
      issuedAt: docRecord.issued_at,
    });
    const tmp = `${fullPath}.${randomUUID()}.tmp`;
    await writeFile(tmp, pdfBytes);
    await rename(tmp, fullPath);
    return docRecord;
  }
}

export async function readBillingDocumentPdf(
  doc: BillingDocumentRecord
): Promise<Buffer> {
  const storageRoot = getInvoiceStorageRoot();
  const safeFile = path.basename(doc.storage_rel_path);
  const fullPath = path.join(/*turbopackIgnore: true*/ storageRoot, safeFile);
  return readFile(/*turbopackIgnore: true*/ fullPath);
}
