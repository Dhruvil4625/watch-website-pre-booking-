"use client";

import { MotionConfig } from "motion/react";
import { Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { AnimatedHeadline } from "./AnimatedHeadline";
import { BackButton } from "./BackButton";
import { BookingOffer, LaunchSignup, PrivacyNotice, Support } from "./BookingOffer";
import { ChoiceCards } from "./ChoiceCards";
import { CinematicInput } from "./CinematicInput";
import { CinematicTitleOverlay } from "./CinematicTitleOverlay";
import { ContinueButton } from "./ContinueButton";
import { ExperienceShell } from "./ExperienceShell";
import { GujaratStage } from "./GujaratStage";
import { QuestionScene } from "./QuestionScene";
import { SubmissionSuccess } from "./SubmissionSuccess";
import { GTC_CONFIG } from "@/config/gtc";
import { details, titles, TITLE_AUDIO_URL, type Detail } from "@/config/scenes";
import { preloadTitleAudio, unlockTitleAudioContext } from "@/lib/title-audio";
import { useMotionOverride, useOsReducedMotion, useReservationDraft } from "@/lib/client-stores";
import { useCheckout } from "@/lib/use-booking";
import { AGE_BRACKET_OPTIONS, formatInrFromPaise, validateFields, type FieldErrors } from "@/lib/validation";
import type { OfferSnapshot, ReservationFormState, SceneId } from "@/types/reservation";

const steps: SceneId[] = ["preview", "name", "contact", "billing-delivery", "summary"];
type Question = "name" | "contact" | "billing-delivery";
type TextField = "firstName" | "email" | "phone" | "addressLine1" | "city" | "state" | "postalCode";
type Mode = "story" | "direct" | "skipped";

function track(action: string, step: SceneId, mode: Mode, started: number) {
  window.dispatchEvent(new CustomEvent("gtc:journey", {
    detail: { action, step, mode, elapsedMs: Math.round(performance.now() - started) },
  }));
}

export function ReservationJourney() {
  const { draft: { scene, form }, updateDraft, clearDraft } = useReservationDraft();
  const [motionOverride, setMotion] = useMotionOverride();
  const osReduced = useOsReducedMotion();
  const reduced = motionOverride ?? osReduced;
  const [focused, setFocused] = useState(false);
  const [sound, setSound] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [mode, setMode] = useState<Mode>("direct");
  const [title, setTitle] = useState<keyof typeof titles | null>(null);
  const [detail, setDetail] = useState<Detail>(details[0]);
  const [editing, setEditing] = useState<ReservationFormState | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const closingPlayed = useRef(false);
  const started = useRef(0);
  const alert = useRef<HTMLParagraphElement>(null);
  const checkout = useCheckout(updateDraft, () => track("payment_failed", scene, mode, started.current));
  const { offer: serverOffer, ready, busy, notice, offline, restart } = checkout;
  const canPreview = process.env.NODE_ENV === "development" && ready && !offline &&
    !!serverOffer && !serverOffer.checkoutEnabled && !form.bookingId;
  const preview = canPreview && previewing;
  // Only the display uses these values. The checkout hook keeps the original
  // server offer, with checkout disabled, throughout a local walkthrough.
  const offer: OfferSnapshot | undefined = preview ? {
    ...serverOffer, paymentMode: "test", isTestSampleAmount: true, bookingType: "advance_deposit",
    amountDueNowPaise: 100000, fullPricePaise: 500000, productDescription: "GTC Launch Edition",
    remainingBalanceTerms: "Pay the remaining ₹4,000 before dispatch.",
    deliveryEstimate: "6–8 weeks after the reveal, within India.",
    refundCancellationPolicy: "Cancel before dispatch for a full refund.",
    taxConfiguration: "Included in the total.", shippingConfiguration: "Standard delivery included.",
    supportEmail: "support@example.invalid", legalMerchantName: GTC_CONFIG.brand.fullName,
    merchantAddress: GTC_CONFIG.brand.location,
  } : serverOffer;
  const enabled = preview || (!!serverOffer?.checkoutEnabled && !offline);
  const reviewing = scene === "summary";
  const refunded = form.bookingStatus === "REFUNDED";
  const step = steps.indexOf(scene) + 1;
  const heading = `scene-${scene}-title`;
  const film = scene === "opening" ? "temple" : scene === "preview" ? detail.id : scene === "name" ? "crown"
    : scene === "contact" || scene === "billing-delivery" ? "bracelet" : "rotor";

  useEffect(() => {
    started.current ||= performance.now();
    if (title) track("title", scene, mode, started.current);
    else if (scene === "success") track(refunded ? "refunded" : "confirmed", scene, mode, started.current);
    else track("view", scene, mode, started.current);
    const exit = () => track("exit", scene, mode, started.current);
    window.addEventListener("pagehide", exit);
    return () => window.removeEventListener("pagehide", exit);
  }, [scene, mode, title, refunded]);

  useEffect(() => {
    if (notice && !busy) alert.current?.focus();
  }, [notice, busy, scene]);

  function go(next: SceneId, patch?: Partial<ReservationFormState>) {
    setFocused(false);
    setErrors({});
    checkout.setNotice("");
    updateDraft(prev => ({ scene: next, form: { ...prev.form, ...patch } }));
  }

  function change<K extends keyof ReservationFormState>(key: K, value: ReservationFormState[K]) {
    setErrors(prev => ({ ...prev, [key]: undefined }));
    updateDraft(prev => ({ ...prev, form: { ...prev.form, [key]: value } }));
  }

  function enter(story: boolean) {
    setDetail(details[0]);
    const play = story && !reduced && mode !== "skipped";
    setMode(play ? "story" : mode === "skipped" ? mode : "direct");
    if (play) setTitle("opening");
    go("preview");
  }

  function toggleSound() {
    if (!sound) {
      unlockTitleAudioContext();
      void preloadTitleAudio(TITLE_AUDIO_URL);
    }
    setSound(!sound);
  }

  function edit(section: Question) {
    setEditing(form);
    go(section);
  }

  function back() {
    if (editing) {
      go("summary", editing);
      setEditing(null);
    } else go(steps[step - 2] ?? "opening");
  }

  function submit() {
    if (reviewing && (previewing || !enabled)) return;
    const issues = validateFields(scene, form);
    setErrors(issues);
    if (Object.keys(issues).length) {
      requestAnimationFrame(() => {
        document.querySelector<HTMLElement>('main input[aria-invalid="true"], [role="radiogroup"][aria-invalid="true"] [tabindex="0"]')?.focus();
      });
      return;
    }
    if (reviewing) {
      void checkout.pay(form);
      return;
    }
    const next = editing ? "summary" : steps[step];
    if (!editing && next === "summary" && !closingPlayed.current && mode === "story" && !reduced) {
      closingPlayed.current = true;
      setTitle("closing");
    }
    setEditing(null);
    go(next, { termsAccepted: false });
  }

  function reset() {
    checkout.reset();
    clearDraft();
    setEditing(null);
    setMode("direct");
    setErrors({});
    setFocused(false);
    closingPlayed.current = false;
    void checkout.refresh();
  }

  function field(key: TextField, label: string, autoComplete: string, props: Partial<ComponentProps<typeof CinematicInput>> = {}) {
    return <CinematicInput name={key} label={label} autoComplete={autoComplete} value={form[key]} required
      error={errors[key]} onChange={value => change(key, value)} {...props} />;
  }

  const message = notice && <p ref={alert} tabIndex={-1} role="alert"
    className="rounded-lg border border-[#e8ae85aa] bg-[#261c1a] p-4 text-sm leading-relaxed text-[#ffe4d1]">{notice}</p>;
  const unavailable = offline ? (
    <div role="alert" className="space-y-2">
      <p>We couldn’t load the current offer. Your details are still here.</p>
      <button type="button" className="journey-link" onClick={() => void checkout.refresh()}>Try again</button>
    </div>
  ) : <LaunchSignup reduced={reduced} />;

  function review(label: string, section: Question, text: string) {
    return (
      <div className="flex items-center justify-between gap-4 border-b border-[#c7a67b44] py-2">
        <div className="min-w-0"><h2 className="mb-1 text-xs text-[#e1c395]">{label}</h2><p>{text}</p></div>
        <button className="journey-link shrink-0" type="button" aria-label={`Edit ${label.toLowerCase()}`} onClick={() => edit(section)}>Edit</button>
      </div>
    );
  }

  function content() {
    if (scene === "opening") return <>
      <AnimatedHeadline id={heading} eyebrow="Gujarat Time Watch Company" reducedMotion={reduced}
        headline={<>A first glimpse <em>of GTC.</em></>}
        subheadline="From the stepwell of Modhera to the mountains on our rotor. Explore the details before the full watch is revealed at launch." />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <ContinueButton label={enabled ? "Explore the story" : "Explore the details"} onClick={() => enter(true)} disabled={!ready} reducedMotion={reduced} />
        {ready && !offline && <button type="button" className="journey-link" onClick={() => enter(false)}>
          {enabled ? "Go to pre-booking" : "Notify me at launch"}
        </button>}
        {previewButton}
      </div>
      {!ready && <p role="status">Checking availability…</p>}
      {!reduced && mode !== "skipped" && <button type="button" aria-pressed={sound}
        className="inline-flex min-h-11 items-center gap-2 text-sm text-[#f3d5aa]" onClick={toggleSound}>
        {sound ? <Volume2 size={17} /> : <VolumeX size={17} />} Sound {sound ? "on" : "off"}
      </button>}
    </>;

    if (scene === "preview") return <>
      <AnimatedHeadline id={heading} eyebrow="The launch edition · Gujarat, India" reducedMotion={reduced} headline={detail.title} />
      <div className="flex gap-1 rounded-full border border-[#d1b38455] bg-[#080b17cc] p-1 text-sm sm:max-w-sm" role="group" aria-label="Watch details">
        {details.map(item => <button key={item.id} type="button" aria-pressed={item === detail} onClick={() => setDetail(item)}
          className="min-h-11 flex-1 rounded-full px-2 transition-colors aria-pressed:bg-[#e6c595] aria-pressed:text-[#101623]">{item.name}</button>)}
      </div>
      {enabled && offer ? <>
        <BookingOffer offer={offer} preview={preview} />
        <ContinueButton label="Start pre-booking" onClick={() => go("name")} reducedMotion={reduced} />
      </> : <>{previewButton}{unavailable}</>}
      <div><BackButton onClick={back} reducedMotion={reduced} /></div>
    </>;

    if (scene === "verifying") return <>
      <AnimatedHeadline id={heading} eyebrow={form.bookingReference || "GTC"} reducedMotion={reduced}
        headline="Payment status" subheadline="Please wait for confirmation before making another payment." />
      {message}
      <div className="space-y-3">
        {restart ? <button type="button" className="journey-link" onClick={reset}>Return to the opening</button> :
          <ContinueButton label={busy || !ready ? "Checking status…" : "Check payment status"} loading={busy || !ready}
            onClick={checkout.checkStatus} reducedMotion={reduced} />}
        <p><Support offer={offer} /></p>
      </div>
    </>;

    if (scene === "success") return <SubmissionSuccess reservation={form} offer={offer} reducedMotion={reduced} onReset={reset} />;

    return <form noValidate onSubmit={e => { e.preventDefault(); submit(); }}>
      <fieldset disabled={busy} className="min-w-0 space-y-5">
        {message}
        {scene === "name" && <>
          <AnimatedHeadline id={heading} eyebrow="The crown" headline="What should we call you?" reducedMotion={reduced} />
          {field("firstName", "First name", "given-name", { maxLength: 50 })}
          <div className="space-y-2">
            <p className="text-sm">Are you 18 or older?</p>
            <ChoiceCards legend="Are you 18 or older?" options={AGE_BRACKET_OPTIONS} columns={2} selectedId={form.ageBracket || null}
              onSelect={value => change("ageBracket", value)} reducedMotion={reduced} error={errors.ageBracket} />
            {(form.ageBracket === "under-18" || errors.ageBracket) && <p id="age-error" className="text-sm text-[#ffb69e]" role="alert">
              {form.ageBracket === "under-18" ? "You must be 18 or older to pre-book. You can still explore the watch details." : errors.ageBracket}
            </p>}
          </div>
        </>}
        {scene === "contact" && <>
          <AnimatedHeadline id={heading} personalizedName={`Welcome, ${form.firstName.trim()}.`} headline="How can we reach you?"
            subheadline="We use your email for the receipt and booking updates. Your phone number helps us resolve delivery questions." reducedMotion={reduced} />
          {field("email", "Email address", "email", { type: "email", inputMode: "email", maxLength: 120 })}
          {field("phone", "Phone number", "tel", { type: "tel", inputMode: "tel", maxLength: 24 })}
          <p className="text-sm leading-relaxed">Marketing is optional. Read our <PrivacyNotice />.</p>
        </>}
        {scene === "billing-delivery" && <>
          <AnimatedHeadline id={heading} eyebrow="Billing and delivery · India" headline="Where should we send your watch?" reducedMotion={reduced} />
          {field("addressLine1", "House, street and area", "street-address", { maxLength: 160 })}
          {field("city", "City", "address-level2", { maxLength: 80 })}
          <div className="grid grid-cols-[1.4fr_1fr] gap-3">
            {field("state", "State or UT", "address-level1", { maxLength: 80 })}
            {field("postalCode", "PIN code", "postal-code", { inputMode: "numeric", maxLength: 6 })}
          </div>
        </>}
        {scene === "summary" && <>
          <AnimatedHeadline id={heading} eyebrow={form.bookingReference || "Final review"} headline="Review your pre-booking." reducedMotion={reduced} />
          <div className="space-y-1 text-sm leading-relaxed">
            {review("Name and eligibility", "name", `${form.firstName} · 18 or older`)}
            {review("Contact details", "contact", `${form.email} · ${form.phone}`)}
            {review("Delivery address", "billing-delivery", `${form.addressLine1}, ${form.city}, ${form.state} ${form.postalCode}, India`)}
          </div>
          {enabled && offer ? <>
            <BookingOffer offer={offer} preview={preview} />
            {restart ? <button type="button" className="journey-link" onClick={() => { checkout.reset(); go("summary", { bookingReference: "", bookingId: "", bookingToken: "", privacyConsent: false, termsAccepted: false }); }}>
              Start a fresh review
            </button> : <div className="space-y-2 text-sm leading-relaxed">
              <label className="check-line">
                <input type="checkbox" required checked={form.privacyConsent} aria-invalid={!!errors.privacyConsent}
                  aria-describedby={errors.privacyConsent && "privacy-error"} onChange={e => change("privacyConsent", e.target.checked)} />
                <span>I agree to the use of my details for this booking as described in the <PrivacyNotice />.</span>
              </label>
              {errors.privacyConsent && <p id="privacy-error" role="alert">{errors.privacyConsent}</p>}
              <label className="check-line"><input type="checkbox" required checked={form.termsAccepted} aria-invalid={!!errors.termsAccepted}
                aria-describedby={errors.termsAccepted && "terms-error"} onChange={e => change("termsAccepted", e.target.checked)} />
                I accept the price, payment, delivery and cancellation terms shown above.
              </label>
              {errors.termsAccepted && <p id="terms-error" role="alert">{errors.termsAccepted}</p>}
              <label className="check-line"><input type="checkbox" checked={form.marketingConsent} onChange={e => change("marketingConsent", e.target.checked)} />
                Send me occasional news from GTC (optional).
              </label>
            </div>}
          </> : null}
        </>}
        <div className="flex flex-wrap items-center gap-3">
          {scene === "summary" ? (enabled && offer?.amountDueNowPaise && !restart ?
            <ContinueButton type="submit" label={`${offer.paymentMode === "test" ? "Test payment" : "Pay"} ${formatInrFromPaise(offer.amountDueNowPaise)}`}
              disabled={previewing} loading={busy} reducedMotion={reduced} /> : null) :
            <ContinueButton type="submit" label={editing ? "Save changes" : scene === "billing-delivery" ? "Review pre-booking" : "Continue"}
              disabled={scene === "name" && form.ageBracket === "under-18"} reducedMotion={reduced} />}
          <BackButton label={editing ? "Cancel" : "Back"} onClick={back} reducedMotion={reduced} />
        </div>
      </fieldset>
    </form>;
  }

  const previewButton = canPreview && !previewing && (
    <button type="button" className="journey-link" onClick={() => {
      setPreviewing(true);
      enter(true);
    }}>Preview all 5 steps</button>
  );

  return (
    <MotionConfig reducedMotion={reduced ? "always" : "never"}>
      <ExperienceShell currentStep={step} totalSteps={steps.length} showProgress={step > 0 && enabled}
        reducedMotion={reduced} isOsMotionDefault={motionOverride === null && osReduced}
        isInputFocused={focused} onInputFocusChange={setFocused} onToggleReducedMotion={() => setMotion(!reduced)}
        inertBackground={!!title} onBrandClick={() => {
          if (busy || scene === "verifying") return;
          if (scene === "success") reset();
          else { setEditing(null); go("opening"); }
        }}
        stageSlot={<GujaratStage scene={scene} film={film} paused={focused || busy || !!title} reducedMotion={reduced} />}>
        <QuestionScene sceneKey={scene} labelledBy={heading} reducedMotion={reduced}>
          {preview && !title && (
            <div className="flex flex-wrap items-center gap-x-4 text-sm text-[#f3d5aa]">
              <span>Local preview · Use sample details · Payments off</span>
              <button type="button" className="journey-link" onClick={() => {
                setPreviewing(false);
                setEditing(null);
                setMode("direct");
                closingPlayed.current = false;
                go("opening", GTC_CONFIG.initialFormState);
              }}>Exit preview</button>
            </div>
          )}
          {!title && content()}
          {reviewing && !enabled && unavailable}
        </QuestionScene>
      </ExperienceShell>
      {title && <CinematicTitleOverlay config={titles[title]} soundEnabled={sound} onToggleSound={toggleSound}
        reducedMotion={reduced} onComplete={skipped => {
          if (skipped) { setMode("skipped"); track("skip", scene, mode, started.current); }
          setTitle(null);
          requestAnimationFrame(() => document.querySelector<HTMLElement>("main section")?.focus({ preventScroll: true }));
        }} />}
    </MotionConfig>
  );
}
