import { createHash } from "node:crypto";
import { z } from "zod";
import type { Offer } from "@/lib/checkout";

const text = z.string().trim().min(1).max(350);
const paise = z.int().nonnegative();

export const testOfferSchema = z.strictObject({
  merchant: text,
  address: text,
  support: z.email(),
  description: text,
  type: z.enum(["advance_deposit", "full_preorder"]),
  quantity: z.int().positive(),
  currency: z.literal("INR"),
  subtotal: paise,
  tax: paise,
  shipping: paise,
  total: paise.positive(),
  due: paise.positive(),
  taxDetails: text,
  balanceTerms: text,
  delivery: text,
  cancellation: text,
  terms: text,
  termsVersion: text,
  privacyVersion: text,
}).refine(o => o.total === o.subtotal + o.tax + o.shipping &&
  (o.type === "advance_deposit" ? o.due < o.total : o.due === o.total));

export function currentOffer(): Offer | null {
  if (process.env.PAYMENT_MODE !== "test" || !process.env.GTC_TEST_OFFER) return null;
  try {
    const offer = testOfferSchema.parse(JSON.parse(process.env.GTC_TEST_OFFER));
    const version = createHash("sha256").update(JSON.stringify(offer)).digest("hex");
    return { ...offer, version };
  } catch {
    return null;
  }
}

// This build has no live checkout path. Never fall back to production keys.
export function testKeys() {
  const key = process.env.RAZORPAY_TEST_KEY_ID;
  const secret = process.env.RAZORPAY_TEST_KEY_SECRET;
  const webhook = process.env.RAZORPAY_TEST_WEBHOOK_SECRET;
  if (process.env.PAYMENT_MODE !== "test" || !key?.startsWith("rzp_test_") ||
      !secret || !webhook || secret === webhook) return null;
  return { key, secret, webhook };
}
