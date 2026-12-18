interface RazorpayCheckoutInstance {
  on: (
    event: "payment.failed",
    cb: (response: { error?: { description?: string } }) => void
  ) => void;
  open: () => void;
}

interface RazorpayCheckoutConstructor {
  new (options: Record<string, unknown>): RazorpayCheckoutInstance;
}

declare global {
  interface Window {
    Razorpay?: RazorpayCheckoutConstructor;
  }
}

let razorpayScriptPromise: Promise<boolean> | null = null;

export function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    const timer = window.setTimeout(fail, 15000);
    script.onload = () => {
      window.clearTimeout(timer);
      if (window.Razorpay) resolve(true);
      else fail();
    };
    script.onerror = fail;
    function fail() {
      window.clearTimeout(timer);
      script.remove();
      razorpayScriptPromise = null;
      resolve(false);
    }
    document.head.appendChild(script);
  });

  return razorpayScriptPromise;
}
