// The previous free reservation endpoint cannot create or confirm paid bookings.
// Historical local and Sheets records remain available to the operator.
export function POST() {
  return Response.json({ ok: false, error: "Please refresh and review the current offer." }, { status: 410 });
}
