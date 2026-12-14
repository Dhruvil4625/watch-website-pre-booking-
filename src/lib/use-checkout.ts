"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CheckoutParameters, CheckoutState, PaymentResult } from "./checkout";
import type { ReservationFormState } from "@/types/reservation";

interface RazorpayDialog {
  open(): void;
  on(name: "payment.failed", listener: () => void): void;
}

declare global {
  interface Window {
    Razorpay?: new (options: CheckoutParameters & {
      name: string;
      description: string;
      prefill: { name: string; email: string; contact: string };
      handler: (result: PaymentResult) => void;
      modal: { ondismiss: () => void };
      retry: { enabled: boolean };
    }) => RazorpayDialog;
  }
}

async function loadCheckout() {
  if (!window.Razorpay) {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      const timer = window.setTimeout(() => {
        script.remove();
        reject(new Error("Checkout timed out."));
      }, 15000);
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => {
        clearTimeout(timer);
        resolve();
      };
      script.onerror = () => {
        clearTimeout(timer);
        reject(new Error("Unable to load Razorpay."));
      };
      document.head.appendChild(script);
    });
  }
  if (!window.Razorpay) throw new Error("Unable to load Razorpay.");
  return window.Razorpay;
}

class CheckoutRequestError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request(action: string, body?: object): Promise<CheckoutState> {
  const response = await fetch("/api/checkout/" + action, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "X-GTC-Request": "checkout" },
    body: body && JSON.stringify(body),
    cache: "no-store", signal: AbortSignal.timeout(22000),
  });
  const result = await response.json();
  if (!response.ok) throw new CheckoutRequestError(response.status, result.error);
  return result;
}

export function useCheckout() {
  const [state, setState] = useState<CheckoutState | null>(null);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [message, setMessage] = useState("");
  const [accepted, accept] = useState(false);
  const locked = useRef(false);

  const refresh = useCallback(async () => {
    if (locked.current) return;
    locked.current = true;
    try {
      const saved = await request("offer");
      setState(saved);
      if (saved.booking) {
        const latest = await request("sync", {});
        setState(latest);
      }
      setUncertain(false);
      setMessage("");
    } catch {
      setUncertain(true);
      setMessage("Connection interrupted. Check the status before trying to pay again.");
    } finally {
      locked.current = false;
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(refresh, 0);
    return () => clearTimeout(timer);
  }, [refresh]);

  const booking = state?.booking;
  useEffect(() => {
    if (!booking || busy) return;
    const recover = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener("visibilitychange", recover);
    return () => document.removeEventListener("visibilitychange", recover);
  }, [booking, busy, refresh]);

  useEffect(() => {
    if (busy || uncertain || !booking) return;
    if (booking.status !== "pending" && !(booking.status === "confirmed" && !booking.documentReady)) return;
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 6000);
    return () => clearInterval(timer);
  }, [booking, busy, uncertain, refresh]);

  async function pay(customer: ReservationFormState) {
    if (!state?.enabled || !state.offer || !accepted || locked.current || uncertain) return;
    locked.current = true;
    setBusy(true);
    setMessage("");
    let started = false;
    try {
      const offer = state.offer;
      const Razorpay = await loadCheckout();
      started = true;
      const result = await request("start", { customer, version: state.offer.version, termsAccepted: accepted });
      setState(result);
      if (!result.checkout) return;
      const params = result.checkout;
      const outcome = await new Promise<PaymentResult | "dismissed" | "failed">(resolve => {
        const dialog = new Razorpay({
          ...params, name: "GTC · TEST", description: offer.description,
          prefill: { name: customer.firstName, email: customer.email, contact: customer.phone },
          handler: data => resolve({
            razorpay_payment_id: data.razorpay_payment_id,
            razorpay_order_id: data.razorpay_order_id,
            razorpay_signature: data.razorpay_signature,
          }),
          modal: { ondismiss: () => resolve("dismissed") },
          retry: { enabled: false },
        });
        dialog.on("payment.failed", () => resolve("failed"));
        dialog.open();
      });
      const updated = typeof outcome === "string"
        ? await request("sync", {})
        : await request("verify", outcome);
      setState(updated);
      if (updated.booking?.status === "ready" && outcome === "dismissed") {
        setMessage("Checkout closed. You can retry with the same booking.");
      }
    } catch (err) {
      if (!started) {
        setMessage("Razorpay could not load. Please try again.");
      } else if (err instanceof CheckoutRequestError && err.status === 409) {
        accept(false);
        setState(await request("offer").catch(() => null));
        setMessage(err.message);
      } else {
        setUncertain(true);
        setMessage("Payment confirmation pending. Check status before paying again.");
      }
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  function statusMessage() {
    if (busy) return "Checking your test payment…";
    if (uncertain) return message;
    if (booking?.status === "pending") return "Payment confirmation pending. Check status before trying again.";
    if (booking?.status === "failed") return "Payment declined. You can retry this booking.";
    return message;
  }

  return { state, pay, busy, uncertain, message: statusMessage(), refresh, accepted, accept };
}
