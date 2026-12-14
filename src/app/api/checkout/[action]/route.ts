import { randomBytes } from "node:crypto";
import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { reservationSubmissionSchema } from "@/lib/validation";
import type { CheckoutState } from "@/lib/checkout";
import { currentOffer, testKeys } from "@/server/offer";
import { processDocument } from "@/server/billing";
import { orderId, paymentId, validSignature } from "@/server/razorpay";
import { reconcile } from "@/server/reconcile";
import {
  type Booking, CheckoutError, db, digest, findBooking, reserve, statusOf, withinLimit,
} from "@/server/store";

const startSchema = z.strictObject({
  customer: reservationSubmissionSchema,
  termsAccepted: z.literal(true),
  version: z.string().length(64),
});
const verifySchema = z.strictObject({
  razorpay_order_id: orderId,
  razorpay_payment_id: paymentId,
  razorpay_signature: z.string().length(64),
});
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const cookie = "gtc_test_session";
const lifetime = 86400;

function summary(booking?: Booking): CheckoutState {
  const offer = currentOffer();
  return { offer, enabled: Boolean(offer && testKeys()), booking: booking ? statusOf(booking) : null };
}

async function handle(request: NextRequest, context: RouteContext<"/api/checkout/[action]">) {
  const { action } = await context.params;
  const token = request.cookies.get(cookie)?.value;
  const post = request.method === "POST";
  const origin = process.env.APP_BASE_URL || request.nextUrl.origin;
  if (post && (request.headers.get("origin") !== origin ||
      request.headers.get("x-gtc-request") !== "checkout" ||
      !request.headers.get("content-type")?.startsWith("application/json"))) {
    throw new CheckoutError(403, "Invalid checkout request.");
  }

  if (!post && action === "offer" && process.env.PAYMENT_MODE !== "test") {
    return NextResponse.json(summary(), { headers });
  }
  if (!post && action === "offer" && !token) {
    const response = NextResponse.json(summary(), { headers });
    response.cookies.set(cookie, randomBytes(32).toString("hex"), {
      httpOnly: true, secure: origin.startsWith("https:"),
      sameSite: "strict", path: "/api/checkout", maxAge: lifetime,
    });
    return response;
  }

  if (!token || !/^[a-f0-9]{64}$/.test(token)) throw new CheckoutError(401, "Restart your private session.");
  const session = digest(token);
  if (!withinLimit(session, 90) || (post && !withinLimit("checkout:all", 300))) {
    throw new CheckoutError(429, "Please wait a minute before checking again.");
  }
  let booking = findBooking("session", session);
  if (booking && Date.now() - booking.created > lifetime * 1000) {
    throw new CheckoutError(401, "Your private booking link has expired. Contact support.");
  }
  if (!post && action === "offer") return NextResponse.json(summary(booking), { headers });
  if (post && action === "start") {
    const offer = currentOffer();
    const keys = testKeys();
    if (!offer || !keys) throw new CheckoutError(503, "Test checkout is unavailable.");
    const parsed = startSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) throw new CheckoutError(400, "Check your details and accept the terms.");
    if (parsed.data.version !== offer.version) throw new CheckoutError(409, "The offer changed. Review it again.");
    if (!withinLimit("orders:" + session, 8)) throw new CheckoutError(429, "Please wait before retrying.");
    const saved = reserve(session, parsed.data.customer, offer);
    booking = await reconcile(saved.booking, undefined, saved.created);
    const result = summary(booking);
    if (booking.payment_id) {
      const ref = booking.ref;
      after(() => processDocument(ref));
    }
    if (booking.order_id && !booking.flagged && ["ready", "failed"].includes(booking.status)) {
      result.checkout = {
        key: keys.key, order_id: booking.order_id, amount: offer.due, currency: offer.currency,
      };
    }
    return NextResponse.json(result, { headers });
  }

  if (!booking) throw new CheckoutError(404, "No booking in this session.");
  if (!post && action === "document") {
    if (!booking.payment_id) throw new CheckoutError(404, "Receipt unavailable.");
    const row = db().prepare("SELECT pdf FROM documents WHERE booking=?").get(booking.ref);
    if (!(row?.pdf instanceof Uint8Array)) throw new CheckoutError(409, "Receipt pending.");
    return new Response(new Uint8Array(row.pdf), { headers: {
      ...headers, "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="GTC-' + booking.ref + '.pdf"',
    } });
  }
  if (post && action === "verify") {
    const keys = testKeys();
    const result = verifySchema.safeParse(await request.json().catch(() => null));
    if (!keys || !result.success || !booking.order_id ||
        result.data.razorpay_order_id !== booking.order_id ||
        !validSignature(booking.order_id + "|" + result.data.razorpay_payment_id,
          result.data.razorpay_signature, keys.secret)) {
      throw new CheckoutError(400, "Could not authenticate the checkout callback.");
    }
    // A signed callback can arrive before the payment appears in the order list.
    // Keep retries blocked even if the subsequent provider fetch is interrupted.
    db().prepare(`INSERT INTO attempts VALUES(?, ?, 'verifying', ?, ?)
      ON CONFLICT(payment_id) DO NOTHING`)
      .run(result.data.razorpay_payment_id, booking.ref, JSON.parse(booking.offer).due, Date.now());
    db().prepare("UPDATE bookings SET status='pending' WHERE ref=? AND payment_id IS NULL").run(booking.ref);
    booking = await reconcile(booking, result.data.razorpay_payment_id);
  } else if (post && action === "sync") {
    booking = await reconcile(booking);
  } else if (post || action !== "status") {
    throw new CheckoutError(404, "Unknown action.");
  }
  if (booking.payment_id) {
    const ref = booking.ref;
    after(() => processDocument(ref));
  }
  return NextResponse.json(summary(booking), { headers });
}

async function route(request: NextRequest, context: RouteContext<"/api/checkout/[action]">) {
  try {
    return await handle(request, context);
  } catch (err) {
    const error = err instanceof CheckoutError ? err : new CheckoutError(503, "Check payment status before retrying.");
    return NextResponse.json({ error: error.message }, { status: error.code, headers });
  }
}

export { route as GET, route as POST };
