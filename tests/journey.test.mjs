import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire, registerHooks } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import ts from "typescript";
import { JSDOM } from "jsdom";

// Compile the production TSX in this test process. No server, network or browser session required.
const src = new URL("../src/", import.meta.url);
registerHooks({
  resolve(id, context, next) {
    if (id.startsWith("@/") || (context.parentURL?.startsWith(src.href) && id.startsWith("."))) {
      const url = id.startsWith("@/") ? new URL(id.slice(2), src) : new URL(id, context.parentURL);
      for (const ext of [".tsx", ".ts"]) {
        if (existsSync(new URL(url.href + ext))) return { url: url.href + ext, shortCircuit: true };
      }
    }
    return next(id, context);
  },
  load(url, context, next) {
    if (!url.startsWith(src.href) || !/\.tsx?$/.test(url)) return next(url, context);
    const fileName = fileURLToPath(url);
    const source = ts.transpileModule(readFileSync(fileName, "utf8"), {
      fileName, compilerOptions: {
        target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
      },
    }).outputText;
    return { source, format: "commonjs", shortCircuit: true };
  },
});

const dom = new JSDOM("<!doctype html><body><div id='root'></div></body>", {
  url: "https://example.invalid", pretendToBeVisual: true,
});
const { window } = dom;
globalThis.window = window;
for (const key of ["document", "HTMLElement", "Element", "HTMLInputElement", "SVGElement", "getComputedStyle",
  "requestAnimationFrame", "cancelAnimationFrame", "MutationObserver", "Node", "self", "Image", "Event", "CustomEvent", "location"]) {
  globalThis[key] = window[key];
}
window.scrollTo = () => {};
window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
window.HTMLMediaElement.prototype.play = async () => {};
window.HTMLMediaElement.prototype.pause = () => {};
globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };

const require = createRequire(import.meta.url);
const React = require("react");
const { createRoot } = require("react-dom/client");
const { fireEvent, within, waitFor } = require("@testing-library/dom");
const { ReservationJourney } = require("@/components/ReservationJourney");
const q = within(document.body);
const button = name => q.getByRole("button", { name });
const click = async element => { fireEvent.click(element); await delay(45); };
const enter = (label, value) => fireEvent.change(q.getByLabelText(label), { target: { value } });
const press = name => click(button(name));
const check = name => click(q.getByRole("checkbox", { name }));

test("a skipped portrait source does not hide a working desktop loop", async t => {
  const { GujaratStage } = require("@/components/GujaratStage");
  const root = createRoot(document.getElementById("root"));
  t.after(() => root.unmount());
  root.render(React.createElement(GujaratStage, {
    scene: "opening", film: "temple", paused: false, reducedMotion: false,
  }));
  await waitFor(() => assert.ok(document.querySelector("video")));
  const video = document.querySelector("video");
  const [portrait, desktop] = video.querySelectorAll("source");
  assert.ok(video.loop && video.muted && video.playsInline);
  assert.equal(portrait.getAttribute("src"), "/videos/mobile/temple.mp4");
  assert.equal(desktop.getAttribute("src"), "/videos/GTC-Review-Desktop.mp4");
  fireEvent.error(portrait);
  fireEvent.playing(video);
  assert.equal(video.hidden, false);
  assert.equal(video.style.opacity, "1");
  fireEvent.error(portrait);
  assert.equal(video.style.opacity, "1");
  fireEvent.error(video);
  assert.equal(video.style.opacity, "0");
  fireEvent.playing(video);
  assert.equal(video.hidden, false);
  assert.equal(video.style.opacity, "1");
});

test("reduced motion and the launch route only collect opt-in email", async t => {
  t.mock.property(process, "env", { ...process.env, NODE_ENV: "production" });
  const root = createRoot(document.getElementById("root"));
  t.after(() => root.unmount());
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    if (url === "/api/offer") return Response.json({ ok: true, offer: { version: "c".repeat(64), checkoutEnabled: false } });
    calls.push([url, JSON.parse(options.body)]);
    return Response.json({ ok: true });
  };
  root.render(React.createElement(ReservationJourney));
  await waitFor(() => assert.ok(button("Notify me at launch")), { timeout: 5000 });
  assert.equal(q.queryByRole("button", { name: "Preview all 5 steps" }), null);
  await press(/Click to reduce motion/);
  assert.equal(document.querySelector("video"), null);
  await press("Explore the details");
  assert.equal(q.queryByText("Skip story"), null);
  assert.equal(document.querySelectorAll("input:not([type=checkbox])").length, 1);
  assert.ok(button("Notify me at launch").disabled);
  enter("Email address", "sample@example.invalid");
  await check(/18 or older/);
  await check(/Email me at launch/);
  await press("Notify me at launch");
  await waitFor(() => assert.ok(q.getByText(/on the reveal list/)));
  assert.deepEqual(calls, [["/api/launch", { email: "sample@example.invalid", adult: true, consent: true }]]);
  await press("Back");
  await press(/Click to enable full motion/);
});

test("local preview walks all five steps without a gateway, signup or booking", async t => {
  t.mock.property(process, "env", { ...process.env, NODE_ENV: "development" });
  const root = createRoot(document.getElementById("root"));
  t.after(() => root.unmount());
  const requests = [];
  globalThis.fetch = async url => {
    requests.push(url);
    return Response.json({ offer: { version: "a".repeat(64), checkoutEnabled: false } });
  };
  root.render(React.createElement(ReservationJourney));
  await waitFor(() => assert.ok(button("Preview all 5 steps")), { timeout: 5000 });
  await press("Notify me at launch");
  assert.ok(q.getByText(/hasn’t opened yet/));
  await press("Preview all 5 steps");
  await press("Skip story");
  const step = n => assert.equal(q.getByRole("progressbar").getAttribute("aria-valuenow"), String(n));
  step(1);
  assert.ok(q.getByText(/Sample prices and terms/));
  await press("Start pre-booking");
  step(2);
  enter("First name", "Mira");
  await click(q.getByRole("radio", { name: /18 or older/ }));
  await press("Continue");
  step(3);
  enter("Email address", "mira@example.invalid");
  enter("Phone number", "0000000000");
  await press("Continue");
  step(4);
  enter("House, street and area", "12 Example Lane");
  enter("City", "Surat");
  enter("State or UT", "Gujarat");
  enter("PIN code", "395007");
  await press("Review pre-booking");
  step(5);
  await check(/I agree/);
  await check(/I accept/);
  assert.ok(button(/Test payment/).disabled);
  fireEvent.submit(document.querySelector("form"));
  await press("Exit preview");
  assert.ok(button("Notify me at launch"));
  assert.deepEqual(requests, ["/api/offer"]);
});

test("story skip, adult check, PIN focus, precise edits and price changes before payment", async t => {
  const root = createRoot(document.getElementById("root"));
  t.after(() => { root.unmount(); dom.window.close(); });
  const offer = {
    version: "a".repeat(64), checkoutEnabled: true, paymentMode: "test", termsVersion: "v1",
    amountDueNowPaise: 100000, fullPricePaise: 500000, bookingType: "advance_deposit",
    supportEmail: "hello@example.invalid", productDescription: "GTC Launch Edition",
    remainingBalanceTerms: "Due before dispatch", deliveryEstimate: "Test delivery",
    refundCancellationPolicy: "Test refund policy",
  };
  let saved, revision = 0, checkout, uncertain = false;
  const writes = [];
  globalThis.fetch = async (url, options = {}) => {
    if (url === "/api/offer") return Response.json({ ok: true, offer });
    if (url === "/api/bookings") {
      writes.push(options.method);
      saved = JSON.parse(options.body);
      return Response.json({ ok: true, bookingId: "demo", bookingToken: "session", revision: String(++revision) });
    }
    if (url === "/api/payments/create-order") return Response.json({
      ok: true, amountPaise: offer.amountDueNowPaise, paymentMode: "test", currency: "INR", keyId: "test", orderId: "order",
    });
    if (url === "/api/payments/verify") return Response.json({ ok: false, error: "Waiting for capture" });
    if (url.endsWith("/status")) return Response.json({
      ok: true, details: saved, revision: String(revision), bookingStatus: "PAYMENT_PENDING",
      offerSnapshot: offer, hasOrder: true, canRetry: !uncertain,
    });
    throw new Error("Unexpected request");
  };
  window.Razorpay = class {
    constructor(options) { checkout = options; }
    on(event, handler) { this.failed = handler; }
    open() {}
  };

  root.render(React.createElement(ReservationJourney));
  await waitFor(() => assert.ok(!button("Explore the story").disabled), { timeout: 5000 });
  await press("Go to pre-booking");
  assert.equal(q.queryByText("Skip story"), null);
  assert.ok(button("Start pre-booking"));
  await press("Back");
  await press("Explore the story");
  await press("Skip story");
  assert.equal(document.querySelector("h1").textContent, "Look for the crest on the crown.");
  assert.ok(q.getByText(/Test refund policy/));
  assert.equal(document.querySelectorAll("input").length, 0);
  await press("Rotor");
  assert.match(document.querySelector("h1").textContent, /peaks/);
  await press("Start pre-booking");
  enter("First name", "મીરા");
  await click(q.getByRole("radio", { name: /under 18/ }));
  assert.ok(button("Continue").disabled);
  await click(q.getByRole("radio", { name: /18 or older/ }));
  await press("Continue");
  enter("Email address", "test@example.invalid");
  enter("Phone number", "9876543210");
  await press("Continue");
  enter("House, street and area", "12 Main Street");
  enter("City", "સુરત");
  enter("State or UT", "ગુજરાત");
  enter("PIN code", "1234");
  await press("Review pre-booking");
  assert.equal(document.activeElement, q.getByLabelText("PIN code"));
  assert.equal(document.activeElement.getAttribute("aria-invalid"), "true");
  enter("PIN code", "395007");
  await press("Review pre-booking");
  assert.ok(!q.queryByText("Skip story"));
  assert.ok(q.getAllByRole("checkbox").every(field => !field.checked));
  const accept = async () => { await check(/I agree/); await check(/I accept/); };
  await accept();
  offer.version = "b".repeat(64);
  offer.amountDueNowPaise = 120000;
  await press(/Test payment/);
  assert.equal(writes.length, 0);
  assert.ok(q.getByText(/offer has changed/));
  assert.ok(!q.getByRole("checkbox", { name: /I accept/ }).checked);
  await accept();
  await press(/Test payment/);
  assert.equal(checkout.amount, 120000);
  checkout.modal.ondismiss();
  await waitFor(() => {
    assert.ok(q.getByText("Checkout closed before confirmation."));
    assert.ok(button("Edit delivery address"));
  }, { timeout: 4000 });
  await press("Edit delivery address");
  enter("House, street and area", "34 Corrected Street");
  await press("Save changes");
  assert.ok(q.getByText(/34 Corrected Street/));
  await accept();
  await press(/Test payment/);
  assert.deepEqual(writes, ["POST", "PATCH"]);
  assert.equal(saved.addressLine1, "34 Corrected Street");
  uncertain = true;
  await checkout.handler({ razorpay_order_id: "order", razorpay_payment_id: "pay", razorpay_signature: "signature" });
  await waitFor(() => assert.ok(button("Check payment status")));
  assert.ok(q.getByText("Waiting for capture"));
  assert.equal(q.queryByRole("button", { name: /Test payment/ }), null);
});
