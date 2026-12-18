import type { StoredBookingRow } from "@/server/bookingService";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { PaymentMode } from "@/types/reservation";

export interface RazorpayOrderEntity {
  id: string;
  amount: number;
  amount_paid: number;
  amount_due: number;
  currency: string;
  receipt: string;
  status: "created" | "attempted" | "paid";
}

export interface RazorpayPaymentEntity {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: "created" | "authorized" | "captured" | "refunded" | "failed";
  captured?: boolean;
  error_code?: string | null;
  error_description?: string | null;
}

export function getRazorpayCredentials() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim() || "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || "";
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || "";
  const apiBaseUrl = (
    process.env.RAZORPAY_API_BASE_URL?.trim() || "https://api.razorpay.com/v1"
  ).replace(/\/+$/, "");

  return {
    keyId,
    keySecret,
    webhookSecret,
    apiBaseUrl,
    isConfigured: Boolean(keyId && keySecret),
  };
}

export function validateModeMatchesKey(
  paymentMode: PaymentMode,
  keyId: string
): { ok: boolean; error?: string } {
  if (!keyId) {
    return {
      ok: false,
      error: "Razorpay API credentials are not configured on the server.",
    };
  }
  if (paymentMode === "test" && keyId.startsWith("rzp_live_")) {
    return {
      ok: false,
      error: "Live Razorpay keys cannot be used while PAYMENT_MODE=test.",
    };
  }
  if (paymentMode === "live" && !keyId.startsWith("rzp_live_")) {
    return {
      ok: false,
      error: "Test Razorpay keys cannot be used while LIVE_PAYMENTS_ENABLED=true.",
    };
  }
  return { ok: true };
}

function getAuthHeader(keyId: string, keySecret: string): string {
  const token = Buffer.from(`${keyId}:${keySecret}`, "utf8").toString("base64");
  return `Basic ${token}`;
}

export async function createGatewayOrder(params: {
  amountPaise: number;
  currency: "INR";
  receipt: string;
  notes: Record<string, string>;
}): Promise<RazorpayOrderEntity> {
  const creds = getRazorpayCredentials();
  if (!creds.isConfigured) {
    throw new Error("RAZORPAY_KEYS_MISSING");
  }

  const res = await fetch(`${creds.apiBaseUrl}/orders`, {
    method: "POST",
    headers: {
      Authorization: getAuthHeader(creds.keyId, creds.keySecret),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: params.amountPaise,
      currency: params.currency,
      receipt: params.receipt,
      notes: params.notes,
    }),
    cache: "no-store", signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    const bodyText = await res.text().catch(() => "");
    throw new Error(`Razorpay order creation failed (${res.status}): ${bodyText}`);
  }

  return (await res.json()) as RazorpayOrderEntity;
}

export async function fetchGatewayPayment(
  paymentId: string
): Promise<RazorpayPaymentEntity> {
  const creds = getRazorpayCredentials();
  if (!creds.isConfigured) {
    throw new Error("RAZORPAY_KEYS_MISSING");
  }

  const res = await fetch(
    `${creds.apiBaseUrl}/payments/${encodeURIComponent(paymentId)}`,
    {
      method: "GET",
      headers: {
        Authorization: getAuthHeader(creds.keyId, creds.keySecret),
      },
      cache: "no-store", signal: AbortSignal.timeout(12000),
    }
  );

  if (!res.ok) {
    throw new Error(`Razorpay payment fetch failed (${res.status})`);
  }
  return (await res.json()) as RazorpayPaymentEntity;
}

export async function fetchGatewayOrder(
  orderId: string
): Promise<RazorpayOrderEntity> {
  const creds = getRazorpayCredentials();
  if (!creds.isConfigured) {
    throw new Error("RAZORPAY_KEYS_MISSING");
  }

  const res = await fetch(
    `${creds.apiBaseUrl}/orders/${encodeURIComponent(orderId)}`,
    {
      method: "GET",
      headers: {
        Authorization: getAuthHeader(creds.keyId, creds.keySecret),
      },
      cache: "no-store", signal: AbortSignal.timeout(12000),
    }
  );

  if (!res.ok) {
    throw new Error(`Razorpay order fetch failed (${res.status})`);
  }
  return (await res.json()) as RazorpayOrderEntity;
}

/**
 * Verifies Razorpay Standard Checkout HMAC-SHA256 signature against the
 * SERVER-STORED order ID (`serverOrderId|paymentId`) using timing-safe comparison.
 */
export function verifyCheckoutSignature(params: {
  serverOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): boolean {
  const { keySecret } = getRazorpayCredentials();
  if (!keySecret || !params.razorpaySignature) return false;

  const expected = createHmac("sha256", keySecret)
    .update(`${params.serverOrderId}|${params.razorpayPaymentId}`, "utf8")
    .digest("hex");

  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(params.razorpaySignature.trim(), "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Verifies X-Razorpay-Signature against exact raw request bytes before JSON parsing.
 */
export function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null
): boolean {
  const { webhookSecret } = getRazorpayCredentials();
  if (!webhookSecret || !signatureHeader) return false;

  const expected = createHmac("sha256", webhookSecret)
    .update(rawBody, "utf8")
    .digest("hex");

  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signatureHeader.trim(), "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}


// The last local attempt may be a failure even when a later callback was lost.
export async function inspectOrder(booking: StoredBookingRow) {
  const id = booking.razorpay_order_id;
  const creds = getRazorpayCredentials();
  if (!id || !creds.isConfigured || !validateModeMatchesKey(booking.payment_mode, creds.keyId).ok) {
    throw new Error("STATUS_CHANGED");
  }
  const [order, res] = await Promise.all([
    fetchGatewayOrder(id),
    fetch(`${creds.apiBaseUrl}/orders/${encodeURIComponent(id)}/payments`, {
      headers: { Authorization: getAuthHeader(creds.keyId, creds.keySecret) },
      cache: "no-store", signal: AbortSignal.timeout(10000),
    }),
  ]);
  if (!res.ok || order.id !== id || order.currency !== "INR" || order.amount !== booking.amount_due_paise) {
    throw new Error("STATUS_CHANGED");
  }
  const { items }: { items: RazorpayPaymentEntity[] } = await res.json();
  if (!Array.isArray(items)) throw new Error("STATUS_CHANGED");
  const capture = items.find(p => p.order_id === id && p.status === "captured" &&
    p.currency === "INR" && p.amount === booking.amount_due_paise);
  return {
    paid: order.status === "paid" && order.amount_paid === booking.amount_due_paise ? capture : undefined,
    canRetry: order.status !== "paid" && order.amount_paid === 0 && items.every(p => p.status === "failed"),
  };
}

export async function checkExistingOrder(booking: StoredBookingRow) {
  const result = await inspectOrder(booking).catch(() => null);
  if (!result?.canRetry) throw new Error("STATUS_CHANGED");
}
