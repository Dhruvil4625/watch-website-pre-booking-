import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export interface SheetsExportRecord {
  firstName: string;
  isAdult: boolean;
  email: string;
  phone: string;
  city: string;
  privacyConsent: boolean;
  marketingConsent: boolean;
  reservationId: string;
  createdAt: string;
}

export interface SheetsIntegrationResult {
  delivered: boolean;
  storage: "google-sheets" | "local-dev";
}

/**
 * Optional, non-authoritative Google Sheets reporting sync for verified GTC bookings.
 * Never used to decide payment status and never exposes secrets to the browser.
 */
export async function submitToGoogleSheets(
  record: SheetsExportRecord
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

  const dataDir = path.join(process.cwd(), ".data");
  const filePath = path.join(dataDir, "reservations.json");
  await mkdir(dataDir, { recursive: true });

  let existing: SheetsExportRecord[] = [];
  try {
    const raw = await readFile(filePath, "utf-8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) existing = parsed;
  } catch {
    // First local export; start fresh array cleanly.
  }

  existing.push(record);
  await writeFile(filePath, JSON.stringify(existing, null, 2), "utf-8");

  return { delivered: true, storage: "local-dev" };
}
