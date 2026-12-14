"use client";

import { MotionConfig } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatedHeadline } from "@/components/AnimatedHeadline";
import { BackButton } from "@/components/BackButton";
import { ChoiceCards } from "@/components/ChoiceCards";
import { CinematicInput } from "@/components/CinematicInput";
import { ContinueButton } from "@/components/ContinueButton";
import { ExperienceShell } from "@/components/ExperienceShell";
import { GujaratStage } from "@/components/GujaratStage";
import { QuestionScene } from "@/components/QuestionScene";
import { SubmissionSuccess } from "@/components/SubmissionSuccess";
import { WatchGlimpse } from "@/components/WatchGlimpse";
import { getGlimpseForStage } from "@/config/glimpses";
import { GTC_CONFIG } from "@/config/gtc";
import type { StagePhase } from "@/config/scenes";
import {
  useMotionOverride,
  useOsReducedMotion,
  useReservationDraft,
} from "@/lib/client-stores";
import { validateScene } from "@/lib/validation";
import type {
  ApiReservationResponse,
  ReservationFormState,
  SceneId,
} from "@/types/reservation";

const PROGRESS_SCENES: SceneId[] = [
  "name",
  "adult-check",
  "contact-email",
  "contact-phone",
  "contact-city",
  "privacy",
  "summary",
];

type TransitionPhase = "idle" | "exiting" | "shifting";

const EXIT_MS = 150;
const SHIFT_MS = 740;
const ENTRANCE_SHIFT_MS = 1150;

export function ReservationJourney() {
  const osPrefersReduced = useOsReducedMotion();
  const [motionOverride, setMotionOverride] = useMotionOverride();
  const { draft, updateDraft, clearDraft } = useReservationDraft();

  const [transitionPhase, setTransitionPhase] = useState<TransitionPhase>("idle");
  const [pendingStage, setPendingStage] = useState<StagePhase | null>(null);
  const [sweepTrigger, setSweepTrigger] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [pointer, setPointer] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragLook, setDragLook] = useState<{ yaw: number; pitch: number }>({
    yaw: 0,
    pitch: 0,
  });

  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const scene = draft.scene;
  const form = draft.form;
  const isOsMotionDefault = motionOverride === null && Boolean(osPrefersReduced);
  const reducedMotion = motionOverride ?? Boolean(osPrefersReduced);
  const activeStagePhase: StagePhase = pendingStage ?? scene;

  const clearTransitionTimers = useCallback(() => {
    for (const timer of timersRef.current) {
      clearTimeout(timer);
    }
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearTransitionTimers();
  }, [clearTransitionTimers]);

  const handleToggleReducedMotion = useCallback(() => {
    setMotionOverride(!reducedMotion);
  }, [reducedMotion, setMotionOverride]);

  const handlePointerChange = useCallback((x: number, y: number) => {
    setPointer({ x, y });
  }, []);

  const handleDragLookChange = useCallback((yaw: number, pitch: number) => {
    setDragLook({ yaw, pitch });
  }, []);

  const currentSceneIndex = GTC_CONFIG.sceneOrder.indexOf(scene);
  const progressStepIndex = PROGRESS_SCENES.indexOf(scene);
  const showProgress =
    transitionPhase === "idle" &&
    pendingStage !== "entering" &&
    progressStepIndex !== -1;

  const updateField = <K extends keyof ReservationFormState>(
    key: K,
    value: ReservationFormState[K]
  ) => {
    setErrorMessage(null);
    updateDraft((prev) => ({
      ...prev,
      form: { ...prev.form, [key]: value },
    }));
  };

  /**
   * Immediate jump used for Back, Edit, Skip, and Reduced Motion transitions.
   * Cancels any unfinished scripted transition cleanly.
   */
  const jumpToScene = useCallback(
    (target: SceneId) => {
      clearTransitionTimers();
      setPendingStage(null);
      setTransitionPhase("idle");
      setErrorMessage(null);
      updateDraft((prev) => ({
        ...prev,
        scene: target,
      }));
    },
    [clearTransitionTimers, updateDraft]
  );

  /**
   * Coordinated sequential transition:
   * 1) Fade outgoing question completely out (EXIT_MS)
   * 2) Shift panorama & reveal fixed watch glimpse (SHIFT_MS)
   * 3) Mount incoming question and settle (idle)
   */
  const transitionForwardTo = useCallback(
    (target: SceneId, options?: { isBegin?: boolean; triggerSweep?: boolean }) => {
      if (reducedMotion) {
        if (options?.triggerSweep) setSweepTrigger((n) => n + 1);
        jumpToScene(target);
        return;
      }

      clearTransitionTimers();
      setErrorMessage(null);
      setTransitionPhase("exiting");

      const exitTimer = setTimeout(() => {
        if (options?.triggerSweep) {
          setSweepTrigger((n) => n + 1);
        }
        setPendingStage(options?.isBegin ? "entering" : target);
        setTransitionPhase("shifting");

        const shiftDuration = options?.isBegin ? ENTRANCE_SHIFT_MS : SHIFT_MS;
        const settleTimer = setTimeout(() => {
          setPendingStage(null);
          setTransitionPhase("idle");
          updateDraft((prev) => ({
            ...prev,
            scene: target,
          }));
        }, shiftDuration);

        timersRef.current.push(settleTimer);
      }, EXIT_MS);

      timersRef.current.push(exitTimer);
    },
    [clearTransitionTimers, jumpToScene, reducedMotion, updateDraft]
  );

  const handleBegin = () => {
    transitionForwardTo("name", { isBegin: true });
  };

  const handleSkipTransition = () => {
    const target =
      pendingStage && pendingStage !== "entering"
        ? pendingStage
        : GTC_CONFIG.sceneOrder[currentSceneIndex + 1] ?? "name";
    jumpToScene(target);
  };

  const goBack = () => {
    if (pendingStage === "entering") {
      jumpToScene("opening");
      return;
    }
    if (currentSceneIndex <= 0) return;
    const prevScene = GTC_CONFIG.sceneOrder[currentSceneIndex - 1];
    if (prevScene) {
      jumpToScene(prevScene);
    }
  };

  const goNext = () => {
    if (transitionPhase !== "idle") return;
    const validation = validateScene(scene, form);
    if (!validation.valid) {
      setErrorMessage(validation.message ?? "Please complete this step to continue.");
      return;
    }

    const nextScene = GTC_CONFIG.sceneOrder[currentSceneIndex + 1];
    if (nextScene) {
      transitionForwardTo(nextScene, {
        triggerSweep: scene === "name",
      });
    }
  };

  const handleAdultChoice = (value: "yes" | "no") => {
    setErrorMessage(null);
    updateDraft((prev) => ({
      ...prev,
      form: { ...prev.form, isAdult: value === "yes" },
    }));
  };

  const handleFinalSubmit = async () => {
    if (isSubmitting || transitionPhase !== "idle") return;
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: form.firstName,
          isAdult: form.isAdult,
          email: form.email,
          phone: form.phone,
          city: form.city,
          privacyConsent: form.privacyConsent,
          marketingConsent: form.marketingConsent,
        }),
      });

      const result = (await response.json()) as ApiReservationResponse;
      if (!response.ok || !result.ok || !result.reservationId) {
        setErrorMessage(
          result.error ?? "Please verify your details before submitting."
        );
        return;
      }

      updateDraft((prev) => ({
        scene: prev.scene,
        form: {
          ...prev.form,
          reservationId: result.reservationId ?? "",
          createdAt: result.createdAt ?? new Date().toISOString(),
        },
      }));
      transitionForwardTo("success");
    } catch {
      setErrorMessage(
        "Unable to reach the reservation server. Check your connection and try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    clearTransitionTimers();
    setPendingStage(null);
    setTransitionPhase("idle");
    setErrorMessage(null);
    clearDraft();
  };

  const displayName = form.firstName.trim();
  const activeGlimpse =
    activeStagePhase === "entering" ? null : getGlimpseForStage(activeStagePhase);
  const showQuestionContent = transitionPhase === "idle";

  return (
    <MotionConfig reducedMotion={reducedMotion ? "always" : "user"}>
      <ExperienceShell
        currentStep={progressStepIndex + 1}
        totalSteps={PROGRESS_SCENES.length}
        showProgress={showProgress}
        reducedMotion={reducedMotion}
        isOsMotionDefault={isOsMotionDefault}
        isInputFocused={isInputFocused}
        onInputFocusChange={setIsInputFocused}
        onToggleReducedMotion={handleToggleReducedMotion}
        onPointerChange={handlePointerChange}
        onDragLookChange={handleDragLookChange}
        stageSlot={
          <GujaratStage
            phase={activeStagePhase}
            pointerX={pointer.x}
            pointerY={pointer.y}
            dragYawOffset={dragLook.yaw}
            dragPitchOffset={dragLook.pitch}
            isInputFocused={isInputFocused}
            reducedMotion={reducedMotion}
            sweepTrigger={sweepTrigger}
          />
        }
        glimpseSlot={
          activeGlimpse ? (
            <WatchGlimpse
              glimpse={activeGlimpse}
              revealed={transitionPhase !== "exiting"}
              reducedMotion={reducedMotion}
            />
          ) : undefined
        }
      >
        {transitionPhase === "shifting" ? (
          <div className="flex min-h-36 flex-col items-start justify-end space-y-4">
            {pendingStage === "entering" ? (
              <p className="font-mono text-xs text-[#c7a67b]">
                Turning toward the terrace
              </p>
            ) : null}
            <button
              type="button"
              onClick={handleSkipTransition}
              className="inline-flex min-h-11 items-center rounded-lg border border-[rgba(244,241,234,0.24)] bg-[rgba(11,14,24,0.68)] px-4 py-2 text-xs font-medium text-[#f4f1ea] backdrop-blur-sm transition-colors hover:border-[#c7a67b]"
            >
              Skip
            </button>
          </div>
        ) : null}

        {showQuestionContent && scene === "opening" ? (
          <QuestionScene
            sceneKey="opening"
            labelledBy="scene-opening-title"
            reducedMotion={reducedMotion}
          >
            <AnimatedHeadline
              id="scene-opening-title"
              eyebrow="Gujarat Time Watch Company"
              headline="Gujarat. A new chapter in time."
              subheadline="A stepped sandstone world on the edge of the Rann, with an unrevealed timepiece taking shape."
              reducedMotion={reducedMotion}
            />

            <div className="pt-2">
              <ContinueButton
                label="Begin your reservation"
                onClick={handleBegin}
                reducedMotion={reducedMotion}
              />
            </div>
          </QuestionScene>
        ) : null}

        {showQuestionContent && scene === "name" ? (
          <QuestionScene
            sceneKey="name"
            labelledBy="scene-name-title"
            reducedMotion={reducedMotion}
          >
            <AnimatedHeadline
              id="scene-name-title"
              headline="What should we call you?"
              reducedMotion={reducedMotion}
            />

            <CinematicInput
              label="First name"
              value={form.firstName}
              onChange={(val) => updateField("firstName", val)}
              autoComplete="given-name"
              placeholder="e.g. Dhruvil"
              error={errorMessage}
              maxLength={50}
              required
              onSubmit={goNext}
            />

            <div className="flex items-center justify-between gap-4 pt-2">
              <BackButton onClick={goBack} reducedMotion={reducedMotion} />
              <ContinueButton
                label="Continue"
                onClick={goNext}
                reducedMotion={reducedMotion}
              />
            </div>
          </QuestionScene>
        ) : null}

        {showQuestionContent && scene === "adult-check" ? (
          <QuestionScene
            sceneKey="adult-check"
            labelledBy="scene-adult-title"
            reducedMotion={reducedMotion}
          >
            <AnimatedHeadline
              id="scene-adult-title"
              personalizedName={`Welcome, ${displayName}. Your first glimpse awaits.`}
              headline="Are you 18 years or older?"
              subheadline="This pre-booking is open to adults aged 18 and above."
              reducedMotion={reducedMotion}
            />

            <ChoiceCards
              legend="Age confirmation"
              columns={2}
              options={[
                {
                  id: "yes",
                  label: "Yes, I am 18+",
                  subtitle: "Continue to contact details",
                },
                {
                  id: "no",
                  label: "No",
                  subtitle: "I am under 18 years of age",
                },
              ]}
              selectedId={
                form.isAdult === true
                  ? "yes"
                  : form.isAdult === false
                    ? "no"
                    : null
              }
              onSelect={handleAdultChoice}
              reducedMotion={reducedMotion}
            />

            <div aria-live="polite">
              {form.isAdult === false ? (
                <div className="rounded-xl border border-[rgba(244,241,234,0.16)] bg-[rgba(17,21,35,0.78)] p-4 text-sm leading-relaxed text-[#c2beb6] backdrop-blur-md">
                  Thank you for your interest in GTC, {displayName}. This pre-booking flow is
                  currently intended for adults aged 18 and above, so no contact details will be
                  collected. You may go back or update your answer if needed.
                </div>
              ) : errorMessage ? (
                <p className="text-xs font-medium text-[#e5857b]">{errorMessage}</p>
              ) : null}
            </div>

            <div className="flex items-center justify-between gap-4 pt-2">
              <BackButton onClick={goBack} reducedMotion={reducedMotion} />
              {form.isAdult !== false ? (
                <ContinueButton
                  label="Continue"
                  onClick={goNext}
                  reducedMotion={reducedMotion}
                />
              ) : null}
            </div>
          </QuestionScene>
        ) : null}

        {showQuestionContent && scene === "contact-email" ? (
          <QuestionScene
            sceneKey="contact-email"
            labelledBy="scene-email-title"
            reducedMotion={reducedMotion}
          >
            <AnimatedHeadline
              id="scene-email-title"
              eyebrow="Contact · Step 1 of 3"
              headline={`Where should we send your first look, ${displayName}?`}
              reducedMotion={reducedMotion}
            />

            <CinematicInput
              label="Email address"
              type="email"
              inputMode="email"
              autoComplete="email"
              value={form.email}
              onChange={(val) => updateField("email", val)}
              placeholder="name@example.com"
              hint="Used exclusively for your reservation reference and pre-order updates."
              error={errorMessage}
              maxLength={120}
              required
              onSubmit={goNext}
            />

            <div className="flex items-center justify-between gap-4 pt-2">
              <BackButton onClick={goBack} reducedMotion={reducedMotion} />
              <ContinueButton
                label="Continue"
                onClick={goNext}
                reducedMotion={reducedMotion}
              />
            </div>
          </QuestionScene>
        ) : null}

        {showQuestionContent && scene === "contact-phone" ? (
          <QuestionScene
            sceneKey="contact-phone"
            labelledBy="scene-phone-title"
            reducedMotion={reducedMotion}
          >
            <AnimatedHeadline
              id="scene-phone-title"
              eyebrow="Contact · Step 2 of 3"
              headline="What number can we reach you on?"
              reducedMotion={reducedMotion}
            />

            <CinematicInput
              label="Phone number"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={form.phone}
              onChange={(val) => updateField("phone", val)}
              placeholder="+91 98765 43210"
              hint="Used only for pre-booking confirmation and release coordination."
              error={errorMessage}
              maxLength={24}
              required
              onSubmit={goNext}
            />

            <div className="flex items-center justify-between gap-4 pt-2">
              <BackButton onClick={goBack} reducedMotion={reducedMotion} />
              <ContinueButton
                label="Continue"
                onClick={goNext}
                reducedMotion={reducedMotion}
              />
            </div>
          </QuestionScene>
        ) : null}

        {showQuestionContent && scene === "contact-city" ? (
          <QuestionScene
            sceneKey="contact-city"
            labelledBy="scene-city-title"
            reducedMotion={reducedMotion}
          >
            <AnimatedHeadline
              id="scene-city-title"
              eyebrow="Contact · Step 3 of 3"
              headline="Where will your next chapter begin?"
              reducedMotion={reducedMotion}
            />

            <CinematicInput
              label="City"
              autoComplete="address-level2"
              value={form.city}
              onChange={(val) => updateField("city", val)}
              placeholder="e.g. Surat, Ahmedabad, Mumbai"
              error={errorMessage}
              maxLength={80}
              required
              onSubmit={goNext}
            />

            <div className="flex items-center justify-between gap-4 pt-2">
              <BackButton onClick={goBack} reducedMotion={reducedMotion} />
              <ContinueButton
                label="Continue"
                onClick={goNext}
                reducedMotion={reducedMotion}
              />
            </div>
          </QuestionScene>
        ) : null}

        {showQuestionContent && scene === "privacy" ? (
          <QuestionScene
            sceneKey="privacy"
            labelledBy="scene-privacy-title"
            reducedMotion={reducedMotion}
          >
            <AnimatedHeadline
              id="scene-privacy-title"
              eyebrow="Privacy & consent"
              headline="Review how GTC handles your details."
              subheadline="We collect your name, 18+ confirmation, email, phone number, and city solely to record your GTC pre-booking and contact you with future release updates."
              reducedMotion={reducedMotion}
            />

            <div className="space-y-4 rounded-xl border border-[rgba(244,241,234,0.16)] bg-[rgba(17,21,35,0.76)] p-4 backdrop-blur-md sm:p-5">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={form.privacyConsent}
                  onChange={(e) => updateField("privacyConsent", e.target.checked)}
                  className="mt-1 h-4 w-4 shrink-0 rounded border-[rgba(244,241,234,0.25)] bg-[#0b0e18] accent-[#c7a67b]"
                />
                <span className="text-sm leading-relaxed text-[#f4f1ea]">
                  I have reviewed the{" "}
                  <Link
                    href="/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#c7a67b] underline underline-offset-4 hover:text-[#f4f1ea]"
                  >
                    GTC Privacy Notice
                  </Link>{" "}
                  and consent to processing my details for this pre-booking.
                  <span className="ml-1 text-xs text-[#8b8d9c]">(Required)</span>
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-3 border-t border-[rgba(244,241,234,0.08)] pt-4">
                <input
                  type="checkbox"
                  checked={form.marketingConsent}
                  onChange={(e) => updateField("marketingConsent", e.target.checked)}
                  className="mt-1 h-4 w-4 shrink-0 rounded border-[rgba(244,241,234,0.25)] bg-[#0b0e18] accent-[#c7a67b]"
                />
                <span className="text-sm leading-relaxed text-[#c2beb6]">
                  Receive occasional GTC release notes and private viewing invitations.
                  <span className="ml-1 text-xs text-[#8b8d9c]">(Optional)</span>
                </span>
              </label>
            </div>

            <div aria-live="polite" className="min-h-5">
              {errorMessage ? (
                <p className="text-xs font-medium text-[#e5857b]">{errorMessage}</p>
              ) : null}
            </div>

            <div className="flex items-center justify-between gap-4 pt-2">
              <BackButton onClick={goBack} reducedMotion={reducedMotion} />
              <ContinueButton
                label="Review summary"
                onClick={goNext}
                reducedMotion={reducedMotion}
              />
            </div>
          </QuestionScene>
        ) : null}

        {showQuestionContent && scene === "summary" ? (
          <QuestionScene
            sceneKey="summary"
            labelledBy="scene-summary-title"
            reducedMotion={reducedMotion}
          >
            <AnimatedHeadline
              id="scene-summary-title"
              eyebrow="Review"
              headline={`Ready when you are, ${displayName}.`}
              subheadline="Review your details below before submitting your pre-booking."
              reducedMotion={reducedMotion}
            />

            <dl className="grid grid-cols-1 gap-3 rounded-xl border border-[rgba(244,241,234,0.16)] bg-[rgba(17,21,35,0.78)] p-5 backdrop-blur-md sm:grid-cols-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <dt className="text-xs text-[#8b8d9c]">Name</dt>
                  <dd className="mt-1 text-base font-medium text-[#f4f1ea]">{displayName}</dd>
                </div>
                <button
                  type="button"
                  onClick={() => jumpToScene("name")}
                  className="text-xs text-[#c7a67b] underline underline-offset-4 hover:text-[#f4f1ea]"
                >
                  Edit
                </button>
              </div>
              <div>
                <dt className="text-xs text-[#8b8d9c]">Age confirmation</dt>
                <dd className="mt-1 text-base font-medium text-[#f4f1ea]">18+ confirmed</dd>
              </div>
              <div className="flex items-start justify-between gap-2 sm:col-span-2 border-t border-[rgba(244,241,234,0.08)] pt-3">
                <div>
                  <dt className="text-xs text-[#8b8d9c]">Contact</dt>
                  <dd className="mt-1 text-sm text-[#e2ded6]">
                    {form.email} · {form.phone} · {form.city}
                  </dd>
                </div>
                <button
                  type="button"
                  onClick={() => jumpToScene("contact-email")}
                  className="shrink-0 text-xs text-[#c7a67b] underline underline-offset-4 hover:text-[#f4f1ea]"
                >
                  Edit
                </button>
              </div>
            </dl>

            <div aria-live="polite" className="min-h-5">
              {errorMessage ? (
                <p className="text-xs font-medium text-[#e5857b]">{errorMessage}</p>
              ) : null}
            </div>

            <div className="flex items-center justify-between gap-4 pt-2">
              <BackButton
                onClick={goBack}
                disabled={isSubmitting}
                reducedMotion={reducedMotion}
              />
              <ContinueButton
                label="Reserve My Watch"
                onClick={handleFinalSubmit}
                loading={isSubmitting}
                reducedMotion={reducedMotion}
              />
            </div>
          </QuestionScene>
        ) : null}

        {showQuestionContent && scene === "success" ? (
          <QuestionScene
            sceneKey="success"
            reducedMotion={reducedMotion}
          >
            <SubmissionSuccess
              reservation={form}
              reducedMotion={reducedMotion}
              onReset={handleReset}
            />
          </QuestionScene>
        ) : null}
      </ExperienceShell>
    </MotionConfig>
  );
}
