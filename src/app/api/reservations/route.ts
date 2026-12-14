import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      ok: false,
      error:
        "This endpoint has migrated to /api/bookings with server-verified Razorpay checkout.",
    },
    { status: 410 }
  );
}
