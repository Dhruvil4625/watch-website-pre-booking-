"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BackButton } from "@/components/BackButton";
import { CinematicInput } from "@/components/CinematicInput";
import { ContinueButton } from "@/components/ContinueButton";
import { ExperienceShell } from "@/components/ExperienceShell";
import { QuestionScene } from "@/components/QuestionScene";
import { SubmissionSuccess } from "@/components/SubmissionSuccess";
import { WatchGlimpse } from "@/components/WatchGlimpse";
import { WATCH_GLIMPSE_MANIFEST } from "@/config/glimpses";
import { GTC_CONFIG } from "@/config/gtc";
import { useMotionOverride, useOsReducedMotion, useReservationDraft } from "@/lib/client-stores";
import { useJourneyTransition } from "@/lib/motion";
import { validateScene } from "@/lib/validation";
import { OrderSummary } from "@/components/OrderSummary";
import { money } from "@/lib/checkout";
import { useCheckout } from "@/lib/use-checkout";
import type { ReservationFormState, SceneId } from "@/types/reservation";

const fields = {
  name: {
    key: "firstName", title: "What should we call you?",
    input: { label: "First name", placeholder: "First name", autoComplete: "given-name", maxLength: 50 },
  },
  "contact-city": {
    key: "city", title: "Which city do you live in?",
    input: { label: "City", placeholder: "City", autoComplete: "address-level2", maxLength: 80 },
  },
  "contact-email": {
    key: "email", title: "What’s your email address?",
    input: { label: "Email", placeholder: "name@example.com", type: "email", autoComplete: "email", maxLength: 120 },
  },
  "contact-phone": {
    key: "phone", title: "What’s your phone number?",
    input: { label: "Phone", placeholder: "+91 98765 43210", type: "tel", autoComplete: "tel", maxLength: 24 },
  },
} as const;

export function ReservationJourney() {
  const systemReduced = useOsReducedMotion();
  const [override, setOverride] = useMotionOverride();
  const reduced = override ?? systemReduced;
  const { draft, updateDraft } = useReservationDraft();
  const checkout = useCheckout();
  const booking = checkout.state?.booking;
  const offer = booking?.offer ?? checkout.state?.offer;
  const form = booking?.customer ?? draft.form;
  const destination = booking ? (booking.status === "confirmed" ? "success" : "summary") : draft.scene;
  const transition = useJourneyTransition(destination, reduced);
  const submitting = checkout.busy;
  const changed = booking && offer?.version !== checkout.state?.offer?.version;
  const pending = checkout.uncertain || booking?.status === "pending";
  const { scene, glimpse, active } = transition;
  const [error, setError] = useState<string | null>(null);

  const [editing, setEditing] = useState(false);
  const field = scene in fields ? fields[scene as keyof typeof fields] : null;
  const sceneIndex = GTC_CONFIG.sceneOrder.indexOf(scene);

  useEffect(() => {
    // Retire the old session draft, which contained personal details.
    try { sessionStorage.removeItem("gtc-preorder-draft-v2"); } catch { /* Storage disabled */ }
  }, []);

  useEffect(() => {
    if (scene === "name" && WATCH_GLIMPSE_MANIFEST.length) {
      const preload = new Image();
      preload.src = WATCH_GLIMPSE_MANIFEST[0].src;
    }
  }, [scene]);

  function updateField<K extends keyof ReservationFormState>(key: K, value: ReservationFormState[K]) {
    setError(null);
    checkout.accept(false);
    updateDraft(prev => ({ ...prev, form: { ...prev.form, [key]: value } }));
  }

  function navigate(target: SceneId, edit = false) {
    if (active || submitting) return;
    setError(null);
    setEditing(edit);
    transition.begin();
    updateDraft(prev => ({ ...prev, scene: target }));
  }

  function goNext() {
    const validation = validateScene(scene, form);
    if (validation) {
      setError(validation);
      document.querySelector<HTMLInputElement>(".question input")?.focus();
      return;
    }
    navigate(editing ? "summary" : GTC_CONFIG.sceneOrder[sceneIndex + 1]);
  }

  function goBack() {
    navigate(GTC_CONFIG.sceneOrder[sceneIndex - 1]);
  }

  function toggleMotion() {
    transition.skip();
    setOverride(!reduced);
  }

  return (
    <ExperienceShell yaw={transition.yaw} reducedMotion={reduced} frozen={submitting || Boolean(booking)}
      onToggle={toggleMotion} onSkip={active ? transition.skip : undefined}>
      {glimpse && (
        <div className="reveal" style={{ opacity: transition.glimpseOpacity }}>
          <WatchGlimpse key={glimpse.asset?.src} slot={glimpse.slot} {...glimpse.asset} />
        </div>
      )}
      <QuestionScene scene={scene} active={active} opacity={transition.questionOpacity}>
        {scene === "opening" && (
          <>
            <p className="eyebrow">{offer ? "Pre-booking · Test mode" : "Pre-booking preview"}</p>
            <h1 id="question-title">A new chapter<br /><em>in time.</em></h1>
            <p className="intro">Explore how to reserve a GTC watch before the full reveal. Use sample details for this preview.</p>
            {offer && <p className="intro">{offer.type === "advance_deposit" ? "Deposit" : "Due now"} {money(offer.due)} · Total {money(offer.total)}</p>}
            {checkout.uncertain && <button className="back" onClick={checkout.refresh}>Check booking status</button>}
            <ContinueButton label="Begin preview" onClick={goNext} />
          </>
        )}

        {field && (
          <>
            {scene === "contact-city" && <p className="welcome">Welcome, {form.firstName.trim()}.</p>}
            <h1 id="question-title">{field.title}</h1>
            <CinematicInput key={field.key} {...field.input} required
              value={form[field.key]} onChange={value => updateField(field.key, value)}
              onSubmit={goNext} error={error} />
          </>
        )}

        {scene === "privacy" && (
          <>
            <h1 id="question-title">Your privacy</h1>
            <label className="consent">
              <input type="checkbox" checked={form.privacyConsent} required
                onChange={event => updateField("privacyConsent", event.target.checked)} />
              <span>I’ve read the <Link href="/privacy" target="_blank" rel="noopener noreferrer">
                privacy notice</Link> and agree to GTC using my details for this pre-booking.</span>
            </label>
            <label className="consent">
              <input type="checkbox" checked={form.marketingConsent}
                onChange={event => updateField("marketingConsent", event.target.checked)} />
              <span>Send me GTC release updates by email (optional).</span>
            </label>
          </>
        )}

        {scene === "summary" && (
          <>
            <h1 id="question-title">Review your details</h1>
            <dl className="review">
              {Object.entries(fields).map(([step, item]) => (
                <div key={step}>
                  <dt>{item.input.label}</dt>
                  <dd>{form[item.key].trim()}</dd>
                  {!booking && <button type="button" disabled={submitting} aria-label={`Edit ${item.input.label}`}
                    onClick={() => navigate(step as SceneId, true)}>Edit</button>}
                </div>
              ))}
              <div>
                <dt>Consent</dt>
                <dd>{form.privacyConsent ? "Agreed" : "Required"} · Updates {form.marketingConsent ? "on" : "off"}</dd>
                {!booking && <button type="button" disabled={submitting} aria-label="Edit consent"
                  onClick={() => navigate("privacy", true)}>Edit</button>}
              </div>
            </dl>
            {offer && <OrderSummary offer={offer} />}
            {checkout.state && !checkout.state.enabled && !booking && <p className="notice">
              Preview complete. Pricing and booking terms are pending approval. Checkout is unavailable.
            </p>}
            {changed && <p className="notice">The offer has changed. Contact {offer?.support} about your existing booking before continuing.</p>}
            {booking && <p className="notice break-all">Test booking · {booking.reference}</p>}
            {checkout.state?.enabled && !changed && !pending && !submitting && (
              <label className="consent">
                <input type="checkbox" checked={checkout.accepted}
                  onChange={event => checkout.accept(event.target.checked)} />
                <span>I agree to the test booking terms, cancellation policy and amount due now.</span>
              </label>
            )}
            <div role="status" className="notice">{checkout.message}</div>
          </>
        )}

        {(scene === "privacy" || scene === "summary") && (
          <p className="error" role="alert">{error}</p>
        )}

        {scene !== "opening" && scene !== "success" && (
          <fieldset className="actions" disabled={submitting}>
            {!booking && !submitting && <BackButton onClick={goBack} />}
            {scene !== "summary" && <ContinueButton label={editing || scene === "privacy" ? "Review details" : "Continue"} onClick={goNext} />}
            {scene === "summary" && !submitting && (pending || changed || !checkout.state) &&
              <ContinueButton label="Check status" onClick={checkout.refresh} />}
            {scene === "summary" && offer && checkout.state?.enabled && !pending && !changed && !submitting &&
              <button type="button" className="continue" disabled={!checkout.accepted}
                onClick={() => checkout.pay(form)}>Pay {money(offer.due)} · Test</button>}
          </fieldset>
        )}

        {scene === "success" && booking && <SubmissionSuccess booking={booking} refresh={checkout.refresh} />}
      </QuestionScene>
    </ExperienceShell>
  );
}
