import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { submitToGoogleSheets } from "@/lib/google-sheets";
import { reservationSubmissionSchema } from "@/lib/validation";
import type { ApiReservationResponse, ReservationRecord } from "@/types/reservation";

function generateReservationId(): string {
  const code = randomInt(100000, 999999);
  return `GTC-${code}`;
}

export async function POST(request: Request): Promise<NextResponse<ApiReservationResponse>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 }
    );
  }

  const parsed = reservationSubmissionSchema.safeParse(body);
  if (!parsed.success) {
    const fieldErrors: ApiReservationResponse["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as keyof NonNullable<ApiReservationResponse["fieldErrors"]>;
      if (key && !fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Please review your reservation details.",
        fieldErrors,
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const reservationId = generateReservationId();
  const createdAt = new Date().toISOString();

  const record: ReservationRecord = {
    firstName: data.firstName,
    isAdult: true,
    email: data.email,
    phone: data.phone,
    city: data.city,
    privacyConsent: true,
    marketingConsent: Boolean(data.marketingConsent),
    reservationId,
    createdAt,
  };

  try {
    const result = await submitToGoogleSheets(record);
    return NextResponse.json(
      {
        ok: true,
        reservationId,
        createdAt,
        storage: result.storage,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[GTC] Reservation persistence failed:", err);
    return NextResponse.json(
      {
        ok: false,
        error:
          "We could not record your reservation right now. Please try again in a moment.",
      },
      { status: 500 }
    );
  }
}
