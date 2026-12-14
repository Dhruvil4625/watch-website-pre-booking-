import type { OfferSnapshot, PaymentMode } from "@/types/reservation";

const PENDING = "PENDING_FOUNDER_APPROVAL";

function cleanEnv(name: string): string | null {
  const raw = process.env[name]?.trim();
  if (!raw || raw === PENDING) return null;
  return raw;
}

function parsePositiveIntEnv(name: string): number | null {
  const raw = cleanEnv(name);
  if (!raw) return null;
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

/**
 * Computes the server-owned offer snapshot from approved configuration.
 * Live payments fail closed whenever any commercial, legal, or Razorpay Live
 * input is missing. Test Mode allows explicit sample deposits strictly isolated
 * from live records and clearly labeled TEST MODE.
 */
export function getServerOfferSnapshot(): OfferSnapshot {
  const requestedLive =
    process.env.PAYMENT_MODE?.trim().toLowerCase() === "live" &&
    process.env.LIVE_PAYMENTS_ENABLED?.trim().toLowerCase() === "true";

  const keyId = cleanEnv("RAZORPAY_KEY_ID");
  const keySecret = cleanEnv("RAZORPAY_KEY_SECRET");
  const webhookSecret = cleanEnv("RAZORPAY_WEBHOOK_SECRET");

  const legalMerchantName = cleanEnv("GTC_LEGAL_MERCHANT_NAME");
  const merchantAddress = cleanEnv("GTC_MERCHANT_ADDRESS");
  const supportEmail = cleanEnv("GTC_SUPPORT_EMAIL");
  const gstin = cleanEnv("GTC_MERCHANT_GSTIN");
  const hsnCode = cleanEnv("GTC_PRODUCT_HSN");
  const productDescription = cleanEnv("GTC_PRODUCT_DESCRIPTION");

  const rawBookingType = cleanEnv("GTC_BOOKING_TYPE");
  const bookingType: OfferSnapshot["bookingType"] =
    rawBookingType === "full_preorder" || rawBookingType === "advance_deposit"
      ? rawBookingType
      : "PENDING";

  const fullPricePaise = parsePositiveIntEnv("GTC_FULL_PRICE_PAISE");
  const approvedDueNowPaise = parsePositiveIntEnv("GTC_AMOUNT_DUE_NOW_PAISE");
  const taxConfiguration = cleanEnv("GTC_TAX_CONFIG");
  const shippingConfiguration = cleanEnv("GTC_SHIPPING_CONFIG");
  const remainingBalanceTerms = cleanEnv("GTC_BALANCE_TERMS");
  const deliveryEstimate = cleanEnv("GTC_DELIVERY_ESTIMATE");
  const refundCancellationPolicy = cleanEnv("GTC_REFUND_POLICY");
  const termsVersion = cleanEnv("GTC_TERMS_VERSION") ?? "v1.0-pending";
  const privacyNoticeVersion = cleanEnv("GTC_PRIVACY_VERSION") ?? "v1.0-pending";

  const missingApprovals: string[] = [];
  if (!legalMerchantName) missingApprovals.push("GTC_LEGAL_MERCHANT_NAME");
  if (!merchantAddress) missingApprovals.push("GTC_MERCHANT_ADDRESS");
  if (!supportEmail) missingApprovals.push("GTC_SUPPORT_EMAIL");
  if (!productDescription) missingApprovals.push("GTC_PRODUCT_DESCRIPTION");
  if (bookingType === "PENDING") missingApprovals.push("GTC_BOOKING_TYPE");
  if (!fullPricePaise) missingApprovals.push("GTC_FULL_PRICE_PAISE");
  if (!approvedDueNowPaise) missingApprovals.push("GTC_AMOUNT_DUE_NOW_PAISE");
  if (!deliveryEstimate) missingApprovals.push("GTC_DELIVERY_ESTIMATE");
  if (!refundCancellationPolicy) missingApprovals.push("GTC_REFUND_POLICY");

  const hasLiveKeys =
    Boolean(keyId?.startsWith("rzp_live_")) &&
    Boolean(keySecret) &&
    Boolean(webhookSecret);
  if (requestedLive && !hasLiveKeys) {
    missingApprovals.push("RAZORPAY_LIVE_KEYS_AND_WEBHOOK_SECRET");
  }

  const livePaymentsEnabled =
    requestedLive && hasLiveKeys && missingApprovals.length === 0;
  const paymentMode: PaymentMode = livePaymentsEnabled ? "live" : "test";

  const testSamplePaise = parsePositiveIntEnv("GTC_TEST_DEPOSIT_PAISE") ?? 100000;
  const amountDueNowPaise = livePaymentsEnabled
    ? approvedDueNowPaise
    : approvedDueNowPaise ?? testSamplePaise;
  const isTestSampleAmount = !livePaymentsEnabled && !approvedDueNowPaise;

  const razorpayConfigured = Boolean(keyId && keySecret);
  const checkoutEnabled =
    razorpayConfigured &&
    amountDueNowPaise !== null &&
    amountDueNowPaise > 0 &&
    (paymentMode === "test" || livePaymentsEnabled);

  return {
    brandDisplayName: "GTC",
    legalMerchantName: legalMerchantName ?? PENDING,
    merchantAddress: merchantAddress ?? "PENDING_FOUNDER_APPROVAL (Surat, Gujarat, India)",
    supportEmail: supportEmail ?? PENDING,
    gstin,
    hsnCode,
    productDescription:
      productDescription ??
      "GTC Launch Edition Pre-Booking (Design Unrevealed — Commercial Terms Pending Approval)",
    currency: "INR",
    bookingType: bookingType === "PENDING" ? "advance_deposit" : bookingType,
    fullPricePaise,
    amountDueNowPaise,
    isTestSampleAmount,
    quantity: 1,
    taxConfiguration:
      taxConfiguration ?? "PENDING_FOUNDER_APPROVAL (Awaiting accountant tax confirmation)",
    shippingConfiguration:
      shippingConfiguration ?? "PENDING_FOUNDER_APPROVAL (Shipping terms to be confirmed)",
    remainingBalanceTerms:
      remainingBalanceTerms ??
      "PENDING_FOUNDER_APPROVAL (Advance sample only in Test Mode; balance & timeline require founder confirmation)",
    deliveryEstimate: deliveryEstimate ?? PENDING,
    refundCancellationPolicy:
      refundCancellationPolicy ??
      "PENDING_FOUNDER_APPROVAL (Test Mode demonstration — no live charges processed)",
    termsVersion,
    privacyNoticeVersion,
    paymentMode,
    livePaymentsEnabled,
    razorpayConfigured,
    checkoutEnabled,
    missingApprovals,
  };
}
