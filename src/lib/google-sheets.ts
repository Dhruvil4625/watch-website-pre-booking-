import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { ReservationRecord } from "@/types/reservation";

export interface SheetsIntegrationResult {
  delivered: boolean;
  storage: "google-sheets" | "local-dev";
}

/**
 * Server-side Google Sheets integration adapter for GTC pre-orders.
 *
 * How to connect Google Sheets in production:
 * 1. Create a Google Sheet with columns:
 *    reservationId | createdAt | firstName | isAdult | email | phone | city |
 *    privacyConsent | marketingConsent
 * 2. Deploy a Google Apps Script Web App (`doPost(e)`) that verifies a shared
 *    `secret` token in the JSON body and appends a row to the sheet.
 * 3. Set server-only environment variables in `.env.local` (or Vercel/Netlify):
 *    GOOGLE_SHEETS_WEBHOOK_URL=https://script.google.com/macros/s/.../exec
 *    GOOGLE_SHEETS_WEBHOOK_SECRET=your-private-shared-secret
 *
 * Alternatively, replace the `fetch` call below with the official `googleapis`
 * Sheets API v4 client using a server-side service account credential.
 * Never expose these keys or webhook secrets via `NEXT_PUBLIC_*`.
 */
export async function submitToGoogleSheets(
  record: ReservationRecord
): Promise<SheetsIntegrationResult> {
  const webhookUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim();
  const webhookSecret = process.env.GOOGLE_SHEETS_WEBHOOK_SECRET?.trim();

  if (webhookUrl) {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        secret: webhookSecret || undefined,
        reservation: record,
      }),
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(`Google Sheets webhook responded with HTTP ${response.status}`);
    }

    return { delivered: true, storage: "google-sheets" };
  }

  // Development fallback: persist reservations locally in `.data/reservations.json`
  // so no pre-order is lost while Google Sheets credentials are not configured.
  await saveLocalDevReservation(record);

  return { delivered: true, storage: "local-dev" };
}

async function saveLocalDevReservation(record: ReservationRecord): Promise<void> {
  const dataDir = path.join(process.cwd(), ".data");
  const filePath = path.join(dataDir, "reservations.json");

  await mkdir(dataDir, { recursive: true });

  let existing: ReservationRecord[] = [];
  try {
    const raw = await readFile(filePath, "utf-8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      existing = parsed;
    }
  } catch {
    // First reservation or missing file; start a fresh array.
  }

  existing.push(record);
  await writeFile(filePath, JSON.stringify(existing, null, 2), "utf-8");

  // Log only non-PII operational metadata to server logs.
  console.info(`[GTC] Reservation stored locally: ${record.reservationId}`);
}
