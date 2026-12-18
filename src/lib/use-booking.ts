"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  clearOpaqueBookingRecovery, readOpaqueBookingRecovery, saveOpaqueBookingRecovery,
  type OpaqueBookingSession, type ReservationDraft,
} from "./client-stores";
import { DEPOSIT_PAISE } from "@/config/gtc";
import { loadRazorpayCheckoutScript } from "./razorpay-client";
import type {
  BookingCreateResponse, BookingStatusResponse, CreateOrderResponse,
  OfferSnapshot, ReservationFormState, VerifyPaymentResponse,
} from "@/types/reservation";

type Session = OpaqueBookingSession & { revision?: string };
type Update = (updater: (draft: ReservationDraft) => ReservationDraft) => void;

async function api<T>(path: string, session?: Session, body?: object, method = "POST"): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method: body ? method : "GET", cache: "no-store",
    headers: { "Content-Type": "application/json", ...(session && { "x-booking-token": session.bookingToken }) },
    body: body && JSON.stringify(body), signal: AbortSignal.timeout(30000),
  });
  if (response.status === 401) throw new Error("SESSION_EXPIRED");
  return response.json();
}

async function currentOffer() {
  const { offer } = await api<{ offer: OfferSnapshot }>("offer");
  if (!offer?.version) throw new Error("OFFER_UNAVAILABLE");
  return offer;
}

type Receipt = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
const changed = "The offer has changed. Check the new amount and terms, then confirm again.";
const uncertain = "We couldn’t confirm the outcome yet. Please check the status before trying to pay again.";

export function useCheckout(update: Update, reportFailure: () => void) {
  const [offer, setOffer] = useState<OfferSnapshot>();
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState("");
  const [restart, setRestart] = useState(false);
  const saved = useRef<Session | null>(null);
  const lock = useRef(false);

  const reset = useCallback(() => {
    saved.current = null;
    clearOpaqueBookingRecovery();
    setRestart(false);
    setNotice("");
  }, []);

  const refresh = useCallback(async () => {
    try {
      const latest = await currentOffer();
      setOffer(latest);
      setOffline(false);
      return latest;
    } catch {
      setOffline(true);
    }
  }, []);

  // Only the authenticated status route can return a buyer to review after an interruption.
  const recover = useCallback(async (session: Session, message = "", restore = false) => {
    saved.current = session;
    update(prev => ({ ...prev, scene: "verifying" }));
    setNotice(message);
    try {
      const status = await api<BookingStatusResponse>(`bookings/${session.bookingId}/status`, session);
      if (!status.ok || !status.details || !status.offerSnapshot || !status.revision) throw new Error();
      const complete = status.bookingStatus === "CONFIRMED" || status.bookingStatus === "REFUNDED";
      const retry = !complete && status.canRetry;
      saved.current = { ...session, revision: status.revision };
      const latest = retry ? await refresh() : status.offerSnapshot;
      if (!retry) setOffer(status.offerSnapshot);
      const repriced = retry && latest && latest.version !== status.offerSnapshot.version;
      const oldOrder = Boolean(repriced && status.hasOrder);
      setRestart(oldOrder);
      update(prev => ({
        scene: complete ? "success" : retry ? "summary" : "verifying",
        form: {
          ...prev.form, ...((restore || complete) && status.details),
          bookingId: session.bookingId, bookingToken: session.bookingToken,
          bookingReference: status.bookingReference ?? "", bookingStatus: status.bookingStatus ?? "",
          paymentMode: status.paymentMode ?? "test", amountPaidPaise: status.amountPaidPaise ?? null,
          documentNumber: status.documentNumber ?? "", notificationStatus: status.notificationStatus ?? "",
          confirmedAt: status.confirmedAt ?? "", termsAccepted: false, privacyConsent: false,
        },
      }));
      if (complete) setNotice("");
      else if (oldOrder) setNotice("Your earlier order is unpaid and the offer has changed. Start a fresh review to accept the new terms.");
      else if (repriced) setNotice(changed);
      else if (retry) setNotice(message || "No payment was captured. Please check the details before continuing.");
      else setNotice(message || uncertain);
    } catch (err) {
      if (err instanceof Error && err.message === "SESSION_EXPIRED") {
        setNotice("We can’t access this booking. If you were charged, contact GTC before starting again.");
        setRestart(true);
      } else setNotice(message || uncertain);
    }
  }, [refresh, update]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      const session = readOpaqueBookingRecovery();
      if (session) await recover(session, "", true);
      else await refresh();
      if (active) setReady(true);
    });
    return () => { active = false; };
  }, [recover, refresh]);

  function release() {
    lock.current = false;
    setBusy(false);
  }

  async function checkStatus() {
    if (!saved.current || lock.current) return;
    lock.current = true;
    setBusy(true);
    try { await recover(saved.current, "", true); } finally { release(); }
  }

  async function pay(form: ReservationFormState) {
    if (lock.current || restart || offline || !offer?.checkoutEnabled || !form.termsAccepted || !form.privacyConsent ||
        offer.bookingType !== "advance_deposit" || offer.amountDueNowPaise !== DEPOSIT_PAISE) return;
    lock.current = true;
    setBusy(true);
    setNotice("");
    let handedOff = false;
    const requireReview = () => {
      update(prev => ({ scene: "summary", form: { ...prev.form, termsAccepted: false, privacyConsent: false } }));
      setNotice(changed);
    };
    try {
      const latest = await refresh();
      if (!latest) {
        update(prev => ({ ...prev, form: { ...prev.form, termsAccepted: false, privacyConsent: false } }));
        setNotice("We couldn’t verify the price. Please reconnect and review the offer again.");
        return;
      }
      if (latest.version !== offer.version || !latest.checkoutEnabled) return requireReview();
      if (!await loadRazorpayCheckoutScript() || !window.Razorpay) {
        setNotice("Checkout couldn’t load. Please check your connection and try again.");
        return;
      }

      const prior = saved.current;
      const { firstName, ageBracket, email, phone, city, addressLine1, state, postalCode,
        marketingConsent, privacyConsent, termsAccepted } = form;
      const result = await api<BookingCreateResponse>("bookings", prior ?? undefined, {
        firstName, ageBracket, email, phone, city, addressLine1, state, postalCode,
        marketingConsent, privacyConsent, termsAccepted,
        termsVersion: offer.termsVersion, offerVersion: offer.version,
        ...(prior && { bookingId: prior.bookingId, revision: prior.revision }),
      }, prior ? "PATCH" : "POST");

      if (!result.ok || !result.bookingId || !result.bookingToken || !result.revision) {
        if (prior && ["STATUS_CHANGED", "ORDER_CHANGED"].includes(result.code ?? "")) {
          return await recover(prior, result.error, true);
        }
        if (["OFFER_CHANGED", "CHECKOUT_UNAVAILABLE"].includes(result.code ?? "")) {
          await refresh();
          return requireReview();
        }
        setNotice(result.error || "We couldn’t save your booking. Please try again.");
        return;
      }

      const session = { bookingId: result.bookingId, bookingToken: result.bookingToken, revision: result.revision };
      saved.current = session;
      saveOpaqueBookingRecovery(session);
      update(prev => ({ ...prev, form: { ...prev.form, bookingReference: result.bookingReference ?? "" } }));
      const order = await api<CreateOrderResponse>("payments/create-order", session, {
        bookingId: session.bookingId, revision: session.revision, offerVersion: offer.version,
      });
      if (!order.ok || !order.keyId || !order.orderId || order.amountPaise !== DEPOSIT_PAISE ||
          order.currency !== "INR" || order.paymentMode !== offer.paymentMode) {
        return await recover(session, order.error || changed, true);
      }

      let settled = false;
      let failed = false;
      const finish = async (receipt?: Receipt) => {
        if (settled) return;
        settled = true;
        update(prev => ({ ...prev, scene: "verifying" }));
        let message = failed ? "Payment failed. Please review your details." : "Checkout closed before confirmation.";
        try {
          if (receipt) {
            const verification = await api<VerifyPaymentResponse>("payments/verify", session, {
              bookingId: session.bookingId, razorpayOrderId: receipt.razorpay_order_id,
              razorpayPaymentId: receipt.razorpay_payment_id, razorpaySignature: receipt.razorpay_signature,
            });
            message = verification.ok ? "" : verification.error || uncertain;
            if (verification.status === "PAYMENT_FAILED") reportFailure();
          }
        } catch { message = uncertain; }
        try { await recover(session, message); } finally { release(); }
      };
      const gateway = new window.Razorpay({
        key: order.keyId, order_id: order.orderId, amount: order.amountPaise, currency: order.currency,
        name: "Gujarat Time Watch Company", description: `Watch pre-booking deposit · ${order.bookingReference}`,
        prefill: order.prefill, theme: { color: "#805e36" },
        handler: finish, modal: { ondismiss: () => void finish() }, retry: { enabled: false },
      });
      gateway.on("payment.failed", () => { failed = true; reportFailure(); void finish(); });
      gateway.open();
      handedOff = true;
    } catch {
      if (saved.current) await recover(saved.current, uncertain);
      else setNotice("An interruption prevented checkout. Please check your connection and try again.");
    } finally {
      if (!handedOff) release();
    }
  }

  return { offer, ready, offline, busy, restart, notice, setNotice, checkStatus, refresh, reset, pay };
}
