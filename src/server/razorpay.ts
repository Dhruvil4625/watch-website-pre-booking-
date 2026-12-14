import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { testKeys } from "./offer";
import { CheckoutError, type Booking } from "./store";

export const orderId = z.string().regex(/^order_[a-zA-Z0-9]{1,64}$/);
export const paymentId = z.string().regex(/^pay_[a-zA-Z0-9]{1,64}$/);
const order = z.object({
  id: orderId, amount: z.int(), amount_paid: z.int(), currency: z.literal("INR"),
  receipt: z.string(), status: z.enum(["created", "attempted", "paid"]),
});
const payment = z.object({
  id: paymentId, order_id: orderId, amount: z.int(), currency: z.literal("INR"),
  status: z.enum(["created", "authorized", "captured", "failed", "refunded"]),
  captured: z.boolean(), amount_refunded: z.int().nonnegative(), created_at: z.int(),
});
export type Payment = z.infer<typeof payment>;

export function validSignature(body: string | Uint8Array, signature: string | null, secret: string) {
  if (!signature || !/^[a-fA-F0-9]{64}$/.test(signature)) return false;
  const expected = createHmac("sha256", secret).update(body).digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}

async function gateway(path: string, body?: object): Promise<unknown> {
  const keys = testKeys();
  if (!keys) throw new CheckoutError(503, "Test payments are unavailable.");
  const auth = Buffer.from(keys.key + ":" + keys.secret).toString("base64");
  const response = await fetch("https://api.razorpay.com/v1/" + path, {
    method: body ? "POST" : "GET",
    headers: { Authorization: "Basic " + auth, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new CheckoutError(503, "Payment status unavailable. Check again shortly.");
  return response.json();
}

export async function resolveOrder(booking: Booking, create: boolean) {
  const amount = JSON.parse(booking.offer).due;
  let result;
  if (booking.order_id) {
    result = order.parse(await gateway("orders/" + orderId.parse(booking.order_id)));
  } else if (create) {
    result = order.parse(await gateway("orders", { receipt: booking.ref, amount, currency: "INR" }));
  } else {
    // An interrupted create may already have reached the gateway. Never blindly POST again.
    const found = z.object({ items: order.array() }).parse(await gateway("orders?receipt=" + booking.ref));
    const matches = found.items.filter(item => item.receipt === booking.ref);
    if (matches.length !== 1) throw new CheckoutError(409, "Order creation pending. Check again shortly.");
    result = matches[0];
  }
  if (result.receipt !== booking.ref || result.amount !== amount ||
      (booking.order_id && result.id !== booking.order_id)) {
    throw new CheckoutError(409, "The gateway order does not match this booking.");
  }
  return result;
}

export async function fetchPayment(id: string) {
  const result = payment.parse(await gateway("payments/" + paymentId.parse(id)));
  if (result.id !== id) throw new CheckoutError(409, "Unexpected payment reference.");
  return result;
}

export async function paymentsForOrder(id: string) {
  const result = z.object({ items: payment.array() }).parse(await gateway("orders/" + orderId.parse(id) + "/payments"));
  return result.items;
}
