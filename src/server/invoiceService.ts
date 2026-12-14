import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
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

/**
 * Standard PDF fonts (Helvetica / TimesRoman / Courier) use WinAnsi encoding.
 * Convert currency glyphs (like Rupee ₹) and non-WinAnsi characters safely.
 */
function toWinAnsiSafe(input: string): string {
  return input
    .replace(/\u20B9/g, "INR ")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "?")
    .replace(/\s+/g, " ")
    .trim();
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
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4 portrait

  const sans = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const sansBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const serifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const mono = await pdfDoc.embedFont(StandardFonts.Courier);

  const navy = rgb(0.05, 0.07, 0.12);
  const gold = rgb(0.65, 0.51, 0.34);
  const muted = rgb(0.38, 0.4, 0.46);
  const line = rgb(0.84, 0.82, 0.78);
  const cardBg = rgb(0.97, 0.96, 0.94);

  let y = 785;
  const left = 52;
  const right = 543;

  if (params.isTestDocument) {
    page.drawRectangle({
      x: left,
      y: 798,
      width: right - left,
      height: 24,
      color: rgb(0.98, 0.93, 0.85),
      borderColor: gold,
      borderWidth: 1,
    });
    page.drawText(
      "TEST MODE RECEIPT - NON-TAX TEST DOCUMENT - NO LIVE CHARGE",
      {
        x: left + 12,
        y: 806,
        size: 8.5,
        font: sansBold,
        color: rgb(0.55, 0.32, 0.1),
      }
    );
    y = 760;
  }

  // Brand & title
  page.drawText("GTC", {
    x: left,
    y,
    size: 22,
    font: serifBold,
    color: navy,
  });
  page.drawText(toWinAnsiSafe("Gujarat Time Watch Company"), {
    x: left,
    y: y - 18,
    size: 10,
    font: sans,
    color: muted,
  });

  const docHeading =
    params.documentType === "ADVANCE_PAYMENT_RECEIPT"
      ? "ADVANCE PAYMENT RECEIPT"
      : "PRE-ORDER PAYMENT RECEIPT";
  page.drawText(docHeading, {
    x: right - 210,
    y,
    size: 12,
    font: sansBold,
    color: navy,
  });
  page.drawText(`Doc No: ${toWinAnsiSafe(params.documentNumber)}`, {
    x: right - 210,
    y: y - 16,
    size: 9,
    font: mono,
    color: muted,
  });
  page.drawText(`Issued: ${params.issuedAt.slice(0, 10)}`, {
    x: right - 210,
    y: y - 29,
    size: 9,
    font: mono,
    color: muted,
  });

  y -= 52;
  page.drawLine({
    start: { x: left, y },
    end: { x: right, y },
    thickness: 1,
    color: line,
  });

  // Merchant & Customer columns
  y -= 24;
  page.drawText("MERCHANT DETAILS", {
    x: left,
    y,
    size: 8.5,
    font: sansBold,
    color: gold,
  });
  page.drawText("CUSTOMER / BILLING DETAILS", {
    x: 315,
    y,
    size: 8.5,
    font: sansBold,
    color: gold,
  });

  const merchantLines = [
    toWinAnsiSafe(offer.legalMerchantName),
    toWinAnsiSafe(offer.merchantAddress),
    `Support: ${toWinAnsiSafe(offer.supportEmail)}`,
    offer.gstin ? `GSTIN: ${toWinAnsiSafe(offer.gstin)}` : "GSTIN: Pending confirmation",
  ];
  const customerLines = [
    toWinAnsiSafe(params.booking.first_name),
    toWinAnsiSafe(params.booking.address_line1),
    toWinAnsiSafe(
      `${params.booking.city}, ${params.booking.address_state} - ${params.booking.postal_code}`
    ),
    toWinAnsiSafe(`${params.booking.email} | ${params.booking.phone}`),
  ];

  let my = y - 16;
  for (const l of merchantLines) {
    page.drawText(l.slice(0, 52), { x: left, y: my, size: 9, font: sans, color: navy });
    my -= 14;
  }

  let cy = y - 16;
  for (const l of customerLines) {
    page.drawText(l.slice(0, 48), { x: 315, y: cy, size: 9, font: sans, color: navy });
    cy -= 14;
  }

  y = Math.min(my, cy) - 18;

  // Payment summary card
  page.drawRectangle({
    x: left,
    y: y - 120,
    width: right - left,
    height: 120,
    color: cardBg,
    borderColor: line,
    borderWidth: 1,
  });

  page.drawText("PRE-BOOKING & PAYMENT SUMMARY", {
    x: left + 16,
    y: y - 22,
    size: 9,
    font: sansBold,
    color: gold,
  });

  const rows: [string, string][] = [
    ["Booking Reference", toWinAnsiSafe(params.booking.booking_reference)],
    ["Gateway Payment ID", toWinAnsiSafe(params.paymentId)],
    ["Gateway Order ID", toWinAnsiSafe(params.booking.razorpay_order_id ?? "-")],
    ["Description", toWinAnsiSafe(offer.productDescription).slice(0, 62)],
    ["Quantity", String(offer.quantity)],
    ["Amount Paid Now", formatInrPlain(params.amountPaise)],
  ];

  let ry = y - 40;
  for (const [label, value] of rows) {
    page.drawText(label, { x: left + 16, y: ry, size: 9, font: sans, color: muted });
    page.drawText(value, { x: left + 165, y: ry, size: 9, font: sansBold, color: navy });
    ry -= 14;
  }

  y -= 148;
  page.drawText("TERMS, TAX & BALANCE NOTES", {
    x: left,
    y,
    size: 8.5,
    font: sansBold,
    color: gold,
  });

  const notes = [
    `Booking Type: ${offer.bookingType === "full_preorder" ? "Full Pre-Order" : "Advance Deposit"} (Amount shown is amount verified as captured).`,
    `Full Price: ${offer.fullPricePaise ? formatInrPlain(offer.fullPricePaise) : "PENDING_FOUNDER_APPROVAL"} | Balance: ${toWinAnsiSafe(offer.remainingBalanceTerms)}`,
    `Tax Treatment: ${toWinAnsiSafe(offer.taxConfiguration)}`,
    `Delivery & Refund: ${toWinAnsiSafe(offer.deliveryEstimate)} | ${toWinAnsiSafe(offer.refundCancellationPolicy)}`,
    "Notice: Complete watch design remains unrevealed. This receipt is issued without unreleased watch artwork.",
  ];

  let ny = y - 16;
  for (const lineText of notes) {
    page.drawText(lineText.slice(0, 102), {
      x: left,
      y: ny,
      size: 8,
      font: sans,
      color: muted,
    });
    ny -= 13;
  }

  page.drawLine({
    start: { x: left, y: 74 },
    end: { x: right, y: 74 },
    thickness: 0.5,
    color: line,
  });
  page.drawText(
    "Gujarat Time Watch Company, Surat, India | Authorized electronic billing receipt",
    {
      x: left,
      y: 56,
      size: 8,
      font: sans,
      color: muted,
    }
  );

  return pdfDoc.save();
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
      ? `GTC-TEST-RCPT-2026-${padded}`
      : `GTC-RCPT-2026-${padded}`;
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
    await writeFile(fullPath, pdfBytes);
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
