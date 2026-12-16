"use client";

import { MotionConfig } from "motion/react";
import Image from "next/image";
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
import { CinematicTitleOverlay } from "@/components/CinematicTitleOverlay";
import { WatchGlimpse } from "@/components/WatchGlimpse";
import { getGlimpseForStage } from "@/config/glimpses";
import { GTC_CONFIG } from "@/config/gtc";
import {
  resolveStageScene,
  TITLE_AUDIO_URL,
  type InterludeId,
  type StagePhase,
  VIDEO_INTERLUDES,
} from "@/config/scenes";
import {
  preloadTitleAudio,
  unlockTitleAudioContext,
} from "@/lib/title-audio";
import {
  clearOpaqueBookingRecovery,
  readOpaqueBookingRecovery,
  saveOpaqueBookingRecovery,
  useMotionOverride,
  useOsReducedMotion,
  useReservationDraft,
} from "@/lib/client-stores";
import {
  AGE_BRACKET_OPTIONS,
  formatInrFromPaise,
  validateScene,
} from "@/lib/validation";
import type {
  AgeBracket,
  BookingCreateResponse,
  BookingStatusResponse,
  CreateOrderResponse,
  OfferSnapshot,
  ReservationFormState,
  SceneId,
  VerifyPaymentResponse,
} from "@/types/reservation";

const PROGRESS_SCENES: SceneId[] = [
  "name",
  "about-age",
  "contact-city",
  "contact-email",
  "contact-phone",
  "billing-delivery",
  "privacy",
  "summary",
];

type TransitionPhase = "idle" | "exiting" | "shifting";

const EXIT_MS = 160;
const SHIFT_MS = 420;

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

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => {
      razorpayScriptPromise = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return razorpayScriptPromise;
}

export function ReservationJourney({ availableGlimpses }: { availableGlimpses: string[] }) {
  const osPrefersReduced = useOsReducedMotion();
  const [motionOverride, setMotionOverride] = useMotionOverride();
  const { draft, updateDraft, clearDraft } = useReservationDraft();

  const [transitionPhase, setTransitionPhase] = useState<TransitionPhase>("idle");
  const [pendingStage, setPendingStage] = useState<StagePhase | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isProcessingCheckout, setIsProcessingCheckout] = useState(false);
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [hasPlayedEntryTitle, setHasPlayedEntryTitle] = useState(false);
  const [offer, setOffer] = useState<OfferSnapshot | null>(null);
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
    void preloadTitleAudio(TITLE_AUDIO_URL);
    return () => clearTransitionTimers();
  }, [clearTransitionTimers]);

  // Load server-owned commercial offer snapshot cleanly
  const refreshOffer = useCallback(async () => {
    try {
      const res = await fetch("/api/offer", { cache: "no-store" });
      if (!res.ok) return null;
      const data = (await res.json()) as { ok: boolean; offer?: OfferSnapshot };
      if (data.ok && data.offer) {
        setOffer(data.offer);
        return data.offer;
      }
    } catch {
      // Offer card shows retry state cleanly if unreachable.
    }
    return null;
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/offer", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok: boolean; offer?: OfferSnapshot } | null) => {
        if (active && data?.ok && data.offer) {
          setOffer(data.offer);
        }
      })
      .catch(() => {
        // Ignore transient offline error on initial mount.
      });
    return () => {
      active = false;
    };
  }, []);

  // Recover existing opaque booking session cleanly on reload (without browser PII storage)
  const applyBookingStatus = useCallback(
    (
      bookingId: string,
      bookingToken: string,
      statusData: BookingStatusResponse,
      moveSceneOnConfirm: boolean
    ) => {
      updateDraft((prev) => ({
        scene:
          moveSceneOnConfirm &&
          (statusData.bookingStatus === "CONFIRMED" ||
            statusData.bookingStatus === "REFUNDED")
            ? "success"
            : prev.scene,
        form: {
          ...prev.form,
          firstName: statusData.firstName ?? prev.form.firstName,
          city: statusData.city ?? prev.form.city,
          email: statusData.email ?? prev.form.email,
          phone: statusData.phone ?? prev.form.phone,
          bookingId,
          bookingToken,
          bookingReference:
            statusData.bookingReference ?? prev.form.bookingReference,
          bookingStatus: statusData.bookingStatus ?? prev.form.bookingStatus,
          amountDuePaise: statusData.amountDuePaise ?? prev.form.amountDuePaise,
          amountPaidPaise:
            statusData.amountPaidPaise ?? prev.form.amountPaidPaise,
          paymentMode: statusData.paymentMode ?? prev.form.paymentMode,
          razorpayPaymentId:
            statusData.razorpayPaymentId ?? prev.form.razorpayPaymentId,
          documentNumber:
            statusData.documentNumber ?? prev.form.documentNumber,
          documentReady: Boolean(statusData.documentReady),
          notificationStatus:
            statusData.notificationStatus ?? prev.form.notificationStatus,
          confirmedAt: statusData.confirmedAt ?? prev.form.confirmedAt,
          createdAt: statusData.createdAt ?? prev.form.createdAt,
        },
      }));

      if (statusData.offerSnapshot) {
        setOffer(statusData.offerSnapshot);
      }
    },
    [updateDraft]
  );

  const syncBookingStatus = useCallback(
    async (bookingId: string, bookingToken: string, moveSceneOnConfirm = true) => {
      try {
        const res = await fetch(
          `/api/bookings/${encodeURIComponent(bookingId)}/status`,
          {
            headers: { "x-booking-token": bookingToken },
            cache: "no-store",
          }
        );
        if (!res.ok) return null;
        const statusData = (await res.json()) as BookingStatusResponse;
        if (!statusData.ok) return null;
        applyBookingStatus(bookingId, bookingToken, statusData, moveSceneOnConfirm);
        return statusData;
      } catch {
        return null;
      }
    },
    [applyBookingStatus]
  );

  useEffect(() => {
    const recovered = readOpaqueBookingRecovery();
    if (!recovered) return;
    let active = true;
    fetch(`/api/bookings/${encodeURIComponent(recovered.bookingId)}/status`, {
      headers: { "x-booking-token": recovered.bookingToken },
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((statusData: BookingStatusResponse | null) => {
        if (active && statusData?.ok) {
          applyBookingStatus(
            recovered.bookingId,
            recovered.bookingToken,
            statusData,
            true
          );
        }
      })
      .catch(() => {
        // Ignore transient recovery network error.
      });
    return () => {
      active = false;
    };
  }, [applyBookingStatus]);

  const handleToggleReducedMotion = useCallback(() => {
    setMotionOverride(!reducedMotion);
  }, [reducedMotion, setMotionOverride]);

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
    setStatusMessage(null);
    updateDraft((prev) => ({
      ...prev,
      form: { ...prev.form, [key]: value },
    }));
  };

  const jumpToScene = useCallback(
    (target: SceneId) => {
      clearTransitionTimers();
      setIsInputFocused(false);
      setPendingStage(null);
      setTransitionPhase("idle");
      setErrorMessage(null);
      setStatusMessage(null);
      updateDraft((prev) => ({
        ...prev,
        scene: target,
      }));
    },
    [clearTransitionTimers, updateDraft]
  );

  const transitionForwardTo = useCallback(
    (target: SceneId, options?: { interlude?: InterludeId }) => {
      if (transitionPhase !== "idle" || pendingStage !== null) return;

      clearTransitionTimers();
      // Enter can unmount a focused input without firing blur.
      setIsInputFocused(false);
      setErrorMessage(null);
      setStatusMessage(null);

      // CinematicTitleOverlay handles both full motion (5.2s GSAP wave + audio)
      // and reduced motion (settled complete phrase with immediate continuation).
      // Mount immediately at t=0 so the 0.00-0.40s scrim fade & Web Audio cue stay locked to the click gesture.
      if (options?.interlude) {
        if (options.interlude === "entering") {
          setHasPlayedEntryTitle(true);
        }
        setPendingStage(options.interlude);
        setTransitionPhase("shifting");
        return;
      }

      if (reducedMotion) {
        jumpToScene(target);
        return;
      }

      setTransitionPhase("exiting");
      const exitTimer = setTimeout(() => {
        setPendingStage(target);
        setTransitionPhase("shifting");
        const settleTimer = setTimeout(() => {
          setPendingStage(null);
          setTransitionPhase("idle");
          updateDraft((prev) => ({
            ...prev,
            scene: target,
          }));
        }, SHIFT_MS);
        timersRef.current.push(settleTimer);
      }, EXIT_MS);

      timersRef.current.push(exitTimer);
    },
    [
      clearTransitionTimers,
      jumpToScene,
      pendingStage,
      reducedMotion,
      transitionPhase,
      updateDraft,
    ]
  );

  const handleEnterWithSound = () => {
    if (transitionPhase !== "idle" || pendingStage !== null) return;
    unlockTitleAudioContext();
    setSoundEnabled(true);
    transitionForwardTo("name", {
      interlude: hasPlayedEntryTitle ? undefined : "entering",
    });
  };

  const handleEnterSilently = () => {
    if (transitionPhase !== "idle" || pendingStage !== null) return;
    setSoundEnabled(false);
    transitionForwardTo("name", {
      interlude: hasPlayedEntryTitle ? undefined : "entering",
    });
  };

  const handleSkipTransition = useCallback(() => {
    const target =
      pendingStage && pendingStage in VIDEO_INTERLUDES
        ? VIDEO_INTERLUDES[pendingStage as InterludeId].targetScene
        : pendingStage
          ? (pendingStage as SceneId)
          : (GTC_CONFIG.sceneOrder[currentSceneIndex + 1] ?? "name");
    jumpToScene(target);
  }, [currentSceneIndex, jumpToScene, pendingStage]);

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
    if (transitionPhase !== "idle" || pendingStage !== null) return;
    const validation = validateScene(scene, form);
    if (!validation.valid) {
      setErrorMessage(validation.message ?? "Please complete this step to continue.");
      return;
    }

    const nextScene = GTC_CONFIG.sceneOrder[currentSceneIndex + 1];
    if (!nextScene) return;

    const interlude: InterludeId | undefined =
      scene === "name"
        ? "interlude-crown"
        : scene === "about-age"
          ? "interlude-copy"
          : scene === "contact-city"
            ? "interlude-craft"
            : scene === "privacy"
              ? "interlude-rotor"
              : undefined;

    transitionForwardTo(nextScene, { interlude });
  };

  const handleAgeSelect = (bracket: AgeBracket) => {
    setErrorMessage(null);
    updateDraft((prev) => ({
      ...prev,
      form: { ...prev.form, ageBracket: bracket },
    }));
  };

  const verifyCheckoutResult = async (
    bookingId: string,
    bookingToken: string,
    payload: {
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
    }
  ) => {
    jumpToScene("verifying");
    setStatusMessage("Verifying payment signature and gateway capture status...");

    try {
      const res = await fetch("/api/payments/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-booking-token": bookingToken,
        },
        body: JSON.stringify({
          bookingId,
          bookingToken,
          ...payload,
        }),
      });

      const data = (await res.json()) as VerifyPaymentResponse;
      if (data.status === "CONFIRMED") {
        updateDraft((prev) => ({
          ...prev,
          form: {
            ...prev.form,
            bookingId,
            bookingToken,
            bookingReference: data.bookingReference ?? prev.form.bookingReference,
            bookingStatus: "CONFIRMED",
            amountPaidPaise: data.amountPaidPaise ?? prev.form.amountPaidPaise,
            razorpayPaymentId: data.razorpayPaymentId ?? payload.razorpayPaymentId,
            paymentMode: data.paymentMode ?? prev.form.paymentMode,
            documentNumber: data.documentNumber ?? prev.form.documentNumber,
            documentReady: Boolean(data.documentReady),
            notificationStatus: data.notificationStatus ?? "",
            confirmedAt: data.confirmedAt ?? new Date().toISOString(),
          },
        }));
        transitionForwardTo("success");
        return;
      }

      if (data.status === "CAPTURE_PENDING") {
        updateDraft((prev) => ({
          ...prev,
          form: { ...prev.form, bookingStatus: "CAPTURE_PENDING" },
        }));
        setStatusMessage(
          data.message ??
            "Payment confirmation pending. Please do not pay again while capture completes."
        );
        return;
      }

      updateDraft((prev) => ({
        ...prev,
        form: { ...prev.form, bookingStatus: "PAYMENT_FAILED" },
      }));
      setErrorMessage(
        data.error ?? "Payment verification did not succeed. Review details to retry safely."
      );
      jumpToScene("summary");
    } catch {
      setStatusMessage(
        "Network interrupted while verifying payment. Your booking is saved — check status below before trying again."
      );
    }
  };

  const handlePayNow = async () => {
    if (isProcessingCheckout || transitionPhase !== "idle") return;
    const summaryCheck = validateScene("summary", form);
    if (!summaryCheck.valid) {
      setErrorMessage(
        summaryCheck.message ?? "Please review and accept the stated terms."
      );
      return;
    }

    setErrorMessage(null);
    setStatusMessage(null);
    setIsProcessingCheckout(true);

    try {
      const latestOffer = (await refreshOffer()) ?? offer;
      let bookingId = form.bookingId;
      let bookingToken = form.bookingToken;

      // 1. Persist booking safely on server before creating Razorpay order
      if (!bookingId || !bookingToken) {
        const bookingRes = await fetch("/api/bookings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            firstName: form.firstName,
            ageBracket: form.ageBracket,
            city: form.city,
            email: form.email,
            phone: form.phone,
            addressLine1: form.addressLine1,
            state: form.state,
            postalCode: form.postalCode,
            privacyConsent: form.privacyConsent,
            marketingConsent: form.marketingConsent,
            termsAccepted: form.termsAccepted,
            termsVersion: latestOffer?.termsVersion,
          }),
        });

        const bookingJson = (await bookingRes.json()) as BookingCreateResponse;
        if (
          !bookingRes.ok ||
          !bookingJson.ok ||
          !bookingJson.bookingId ||
          !bookingJson.bookingToken
        ) {
          setErrorMessage(
            bookingJson.error ?? "Unable to save your booking details."
          );
          return;
        }

        bookingId = bookingJson.bookingId;
        bookingToken = bookingJson.bookingToken;
        saveOpaqueBookingRecovery({ bookingId, bookingToken });

        updateDraft((prev) => ({
          ...prev,
          form: {
            ...prev.form,
            bookingId,
            bookingToken,
            bookingReference: bookingJson.bookingReference ?? "",
            bookingStatus: bookingJson.bookingStatus ?? "DRAFT_SAVED",
            amountDuePaise:
              bookingJson.offerSnapshot?.amountDueNowPaise ?? prev.form.amountDuePaise,
            paymentMode:
              bookingJson.offerSnapshot?.paymentMode ?? prev.form.paymentMode,
            createdAt: bookingJson.createdAt ?? new Date().toISOString(),
          },
        }));
      }

      // 2. Create or safely reuse server-priced Razorpay Order
      const orderRes = await fetch("/api/payments/create-order", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-booking-token": bookingToken,
        },
        body: JSON.stringify({ bookingId, bookingToken }),
      });

      const orderJson = (await orderRes.json()) as CreateOrderResponse;
      if (!orderRes.ok || !orderJson.ok || !orderJson.orderId || !orderJson.keyId) {
        if (orderJson.code === "ALREADY_CONFIRMED") {
          await syncBookingStatus(bookingId, bookingToken, true);
          return;
        }
        setErrorMessage(
          orderJson.error ?? "Could not start Razorpay checkout right now."
        );
        return;
      }

      // 3. Lazily load Razorpay Standard Checkout
      const scriptLoaded = await loadRazorpayCheckoutScript();
      if (!scriptLoaded || !window.Razorpay) {
        setErrorMessage(
          "Razorpay Checkout script failed to load. Check your connection and try again."
        );
        return;
      }

      setCheckoutModalOpen(true);
      const rzp = new window.Razorpay({
        key: orderJson.keyId,
        amount: orderJson.amountPaise,
        currency: orderJson.currency ?? "INR",
        name: "GTC — Gujarat Time Watch Company",
        image: `${window.location.origin}${GTC_CONFIG.brand.logoUrl}`,
        description:
          orderJson.paymentMode === "test"
            ? `TEST MODE Pre-Booking (${orderJson.bookingReference})`
            : `Pre-Booking (${orderJson.bookingReference})`,
        order_id: orderJson.orderId,
        prefill: orderJson.prefill,
        notes: {
          booking_reference: orderJson.bookingReference,
        },
        theme: { color: "#c7a67b" },
        modal: {
          ondismiss: () => {
            setCheckoutModalOpen(false);
            setIsProcessingCheckout(false);
            setStatusMessage(
              "Checkout closed before completion. Your details remain saved below so you can retry safely."
            );
            void syncBookingStatus(bookingId, bookingToken, true);
          },
        },
        handler: (response: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => {
          setCheckoutModalOpen(false);
          setIsProcessingCheckout(false);
          void verifyCheckoutResult(bookingId, bookingToken, {
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
          });
        },
      });

      rzp.on("payment.failed", (resp) => {
        setCheckoutModalOpen(false);
        setIsProcessingCheckout(false);
        setErrorMessage(
          resp.error?.description ??
            "Payment was declined or could not complete. Your details are saved for safe retry."
        );
        void syncBookingStatus(bookingId, bookingToken, false);
      });

      rzp.open();
      return;
    } catch {
      setCheckoutModalOpen(false);
      setErrorMessage(
        "Unable to connect to the booking server right now. Please try again."
      );
    } finally {
      setIsProcessingCheckout(false);
    }
  };

  const handleReset = () => {
    clearTransitionTimers();
    clearOpaqueBookingRecovery();
    setHasPlayedEntryTitle(false);
    setPendingStage(null);
    setTransitionPhase("idle");
    setErrorMessage(null);
    setStatusMessage(null);
    clearDraft();
  };

  const displayName = form.firstName.trim();
  const activeInterlude =
    pendingStage && pendingStage in VIDEO_INTERLUDES
      ? VIDEO_INTERLUDES[pendingStage as InterludeId]
      : null;
  const isTitleOverlayActive = Boolean(
    transitionPhase === "shifting" && activeInterlude
  );
  const activeGlimpse =
    activeInterlude || transitionPhase === "shifting"
      ? null
      : getGlimpseForStage(resolveStageScene(activeStagePhase));
  const showQuestionContent = transitionPhase === "idle";
  const amountDueDisplay =
    offer?.amountDueNowPaise !== null && offer?.amountDueNowPaise !== undefined
      ? formatInrFromPaise(offer.amountDueNowPaise)
      : null;

  return (
    <MotionConfig reducedMotion={reducedMotion ? "always" : "user"}>
      {isTitleOverlayActive && activeInterlude ? (
        <CinematicTitleOverlay
          config={activeInterlude}
          visitorName={displayName}
          soundEnabled={soundEnabled}
          reducedMotion={reducedMotion}
          onToggleSound={() => setSoundEnabled((s) => !s)}
          onComplete={handleSkipTransition}
        />
      ) : null}

      <ExperienceShell
        currentStep={progressStepIndex + 1}
        totalSteps={PROGRESS_SCENES.length}
        showProgress={showProgress}
        reducedMotion={reducedMotion}
        isOsMotionDefault={isOsMotionDefault}
        isInputFocused={isInputFocused || checkoutModalOpen || isProcessingCheckout}
        inertBackground={isTitleOverlayActive}
        onInputFocusChange={setIsInputFocused}
        onToggleReducedMotion={handleToggleReducedMotion}
        onBrandClick={() => {
          if (!isProcessingCheckout && !isTitleOverlayActive) {
            jumpToScene("opening");
          }
        }}
        stageSlot={
          <GujaratStage
            phase={activeStagePhase}
            freezeVideo={checkoutModalOpen || isTitleOverlayActive}
            reducedMotion={reducedMotion}
          />
        }
        glimpseSlot={
          activeGlimpse ? (
            <WatchGlimpse
              glimpse={activeGlimpse}
              available={availableGlimpses.includes(activeGlimpse.id)}
              revealed={transitionPhase !== "exiting"}
              reducedMotion={reducedMotion}
            />
          ) : undefined
        }
      >
        {transitionPhase === "shifting" && !activeInterlude ? (
          <div className="flex min-h-36 flex-col items-start justify-end space-y-4">
            <button
              type="button"
              onClick={handleSkipTransition}
              data-testid="skip-video-button"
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
            <Link
              href="/"
              onClick={(e) => {
                e.preventDefault();
                handleEnterSilently();
              }}
              aria-label="GTC — Begin pre-booking"
              className="inline-flex w-fit items-center rounded-xl border border-[rgba(199,166,123,0.34)] bg-[rgba(11,14,24,0.62)] px-3 py-2 backdrop-blur-sm transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c7a67b]"
            >
              <Image
                src={GTC_CONFIG.brand.logoUrl}
                alt="GTC — Gujarat Time Watch Company official logo"
                width={512}
                height={391}
                unoptimized
                priority
                className="h-10 w-auto object-contain sm:h-11"
              />
            </Link>

            <AnimatedHeadline
              id="scene-opening-title"
              eyebrow="Gujarat Time Watch Company"
              headline={<>A new chapter <em>in time.</em></>}
              subheadline="An immersive Gujarat pre-booking experience. Enter with sound for the full opening cue or continue silently."
              reducedMotion={reducedMotion}
              arrivalZoom
            />

            {offer ? (
              <div className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-[rgba(199,166,123,0.28)] bg-[rgba(17,21,35,0.68)] px-3.5 py-2 text-xs text-[#e2ded6] backdrop-blur-sm">
                <span className="font-mono text-[#c7a67b]">
                  {offer.paymentMode === "test" ? "TEST MODE PREVIEW" : "PRE-BOOKING"}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {amountDueDisplay
                    ? offer.isTestSampleAmount
                      ? `Sample booking deposit ${amountDueDisplay} (pending founder commercial approval)`
                      : `Due at booking ${amountDueDisplay}`
                    : "Offer details pending founder approval"}
                </span>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <div className="relative w-fit">
                {!reducedMotion ? (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-1 rounded-xl bg-gradient-to-r from-transparent via-[rgba(199,166,123,0.26)] to-transparent opacity-70 blur-sm"
                  />
                ) : null}
                <div className="relative">
                  <ContinueButton
                    label="Enter with sound"
                    onClick={handleEnterWithSound}
                    reducedMotion={reducedMotion}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleEnterSilently}
                data-testid="enter-silently-button"
                className="inline-flex min-h-12 items-center rounded-lg border border-[rgba(244,241,234,0.28)] bg-[rgba(11,14,24,0.65)] px-5 py-3 text-sm font-medium text-[#f4f1ea] backdrop-blur-sm transition-colors hover:border-[#c7a67b]"
              >
                Enter silently
              </button>

              <button
                type="button"
                onClick={() => jumpToScene("name")}
                data-testid="skip-opening-video"
                className="inline-flex min-h-12 items-center rounded-lg px-3 py-2 text-xs font-medium text-[#c2beb6] underline underline-offset-4 transition-colors hover:text-[#f4f1ea]"
              >
                Skip intro
              </button>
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
              headline="Every story begins with a name. What should we call you?"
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

        {showQuestionContent && scene === "about-age" ? (
          <QuestionScene
            sceneKey="about-age"
            labelledBy="scene-age-title"
            reducedMotion={reducedMotion}
          >
            <AnimatedHeadline
              id="scene-age-title"
              personalizedName={`Welcome, ${displayName}. Your first glimpse awaits.`}
              headline="Which age group best fits you?"
              subheadline="Collected for release eligibility. Your answer never changes the watch design."
              reducedMotion={reducedMotion}
            />

            <ChoiceCards
              legend="Age bracket"
              columns={3}
              options={[...AGE_BRACKET_OPTIONS]}
              selectedId={form.ageBracket || null}
              onSelect={(id) => handleAgeSelect(id as AgeBracket)}
              reducedMotion={reducedMotion}
            />

            <div aria-live="polite">
              {form.ageBracket === "under-18" ? (
                <div className="rounded-xl border border-[rgba(244,241,234,0.16)] bg-[rgba(17,21,35,0.78)] p-4 text-sm leading-relaxed text-[#c2beb6] backdrop-blur-md">
                  Thank you for visiting GTC, {displayName}. Online pre-booking checkout is
                  restricted to adults (18+) until an approved guardian-consent workflow is in
                  place, so no contact or payment details are collected.
                </div>
              ) : errorMessage ? (
                <p className="text-xs font-medium text-[#e5857b]">{errorMessage}</p>
              ) : null}
            </div>

            <div className="flex items-center justify-between gap-4 pt-2">
              <BackButton onClick={goBack} reducedMotion={reducedMotion} />
              {form.ageBracket !== "under-18" ? (
                <ContinueButton
                  label="Continue"
                  onClick={goNext}
                  reducedMotion={reducedMotion}
                />
              ) : null}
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
              eyebrow="Where you are"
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

        {showQuestionContent && scene === "contact-email" ? (
          <QuestionScene
            sceneKey="contact-email"
            labelledBy="scene-email-title"
            reducedMotion={reducedMotion}
          >
            <AnimatedHeadline
              id="scene-email-title"
              eyebrow="Stay connected"
              headline={`Where should we send your booking receipt, ${displayName}?`}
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
              hint="Used for your booking confirmation, payment receipt, and release updates."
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
              eyebrow="Stay connected"
              headline="What mobile number can we reach you on?"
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
              hint="Used for Razorpay prefill and order dispatch coordination."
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

        {showQuestionContent && scene === "billing-delivery" ? (
          <QuestionScene
            sceneKey="billing-delivery"
            labelledBy="scene-address-title"
            reducedMotion={reducedMotion}
          >
            <AnimatedHeadline
              id="scene-address-title"
              eyebrow="Shipment & billing"
              headline="Where should we ship & address your pre-booking?"
              reducedMotion={reducedMotion}
            />

            <div className="space-y-4">
              <CinematicInput
                label="Street or apartment address"
                autoComplete="street-address"
                value={form.addressLine1}
                onChange={(val) => updateField("addressLine1", val)}
                placeholder="House/Flat no., building, street"
                maxLength={160}
                required
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <CinematicInput
                  label="State"
                  autoComplete="address-level1"
                  value={form.state}
                  onChange={(val) => updateField("state", val)}
                  placeholder="e.g. Gujarat"
                  maxLength={80}
                  required
                />

                <CinematicInput
                  label="PIN code"
                  autoComplete="postal-code"
                  inputMode="numeric"
                  value={form.postalCode}
                  onChange={(val) => updateField("postalCode", val)}
                  placeholder="e.g. 395007"
                  maxLength={10}
                  required
                  onSubmit={goNext}
                />
              </div>

              <div aria-live="polite" className="min-h-5">
                {errorMessage ? (
                  <p className="text-xs font-medium text-[#e5857b]">{errorMessage}</p>
                ) : null}
              </div>
            </div>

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
              subheadline="We record your details solely to process your pre-booking, verify payment with Razorpay, and issue your billing receipt."
              reducedMotion={reducedMotion}
            />

            <div className="space-y-4 rounded-xl border border-[rgba(244,241,234,0.16)] bg-[rgba(17,21,35,0.78)] p-4 backdrop-blur-md sm:p-5">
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
                label="Review pre-booking"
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
              eyebrow={
                offer?.paymentMode === "test"
                  ? "Shipment & payment · TEST MODE"
                  : "Shipment & payment"
              }
              headline={`Ready when you are, ${displayName}.`}
              subheadline="Review your shipment details, amount due, and stated terms before Razorpay checkout."
              reducedMotion={reducedMotion}
            />

            <div className="space-y-3">
              <dl className="grid grid-cols-1 gap-2.5 rounded-xl border border-[rgba(244,241,234,0.16)] bg-[rgba(17,21,35,0.82)] p-3.5 text-sm backdrop-blur-md sm:grid-cols-2 sm:p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <dt className="text-xs text-[#8b8d9c]">Name &amp; age group</dt>
                    <dd className="mt-0.5 font-medium text-[#f4f1ea]">
                      {displayName} ({form.ageBracket})
                    </dd>
                  </div>
                  <button
                    type="button"
                    onClick={() => jumpToScene("name")}
                    className="text-xs text-[#c7a67b] underline underline-offset-4 hover:text-[#f4f1ea]"
                  >
                    Edit
                  </button>
                </div>

                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <dt className="text-xs text-[#8b8d9c]">Contact</dt>
                    <dd className="mt-0.5 truncate text-xs text-[#e2ded6]">
                      {form.email} · {form.phone}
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

                <div className="flex items-start justify-between gap-2 border-t border-[rgba(244,241,234,0.08)] pt-2.5 sm:col-span-2">
                  <div>
                    <dt className="text-xs text-[#8b8d9c]">Billing / delivery address</dt>
                    <dd className="mt-0.5 text-xs text-[#e2ded6]">
                      {form.addressLine1}, {form.city}, {form.state} — {form.postalCode}
                    </dd>
                  </div>
                  <button
                    type="button"
                    onClick={() => jumpToScene("billing-delivery")}
                    className="shrink-0 text-xs text-[#c7a67b] underline underline-offset-4 hover:text-[#f4f1ea]"
                  >
                    Edit
                  </button>
                </div>
              </dl>

              {offer ? (
                <div className="rounded-xl border border-[rgba(199,166,123,0.34)] bg-[rgba(17,21,35,0.85)] p-3.5 text-xs backdrop-blur-md sm:p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[#c7a67b]">
                      COMMERCIAL SUMMARY &amp; TERMS
                    </span>
                    <span className="rounded border border-[rgba(199,166,123,0.45)] bg-[rgba(199,166,123,0.12)] px-2 py-0.5 font-mono text-[11px] text-[#e8cfab]">
                      {offer.paymentMode === "test"
                        ? "RAZORPAY TEST MODE"
                        : "LIVE CHECKOUT"}
                    </span>
                  </div>

                  <dl className="mt-2.5 grid grid-cols-1 gap-2 text-[#e2ded6] sm:grid-cols-2">
                    <div>
                      <dt className="text-[#8b8d9c]">Item</dt>
                      <dd className="mt-0.5">{offer.productDescription}</dd>
                    </div>
                    <div>
                      <dt className="text-[#8b8d9c]">
                        {offer.isTestSampleAmount
                          ? "Due now (Test sample deposit)"
                          : "Amount due now"}
                      </dt>
                      <dd className="mt-0.5 text-base font-medium text-[#f4f1ea]">
                        {amountDueDisplay ?? "Pending"} (Qty {offer.quantity})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#8b8d9c]">Full price &amp; balance</dt>
                      <dd className="mt-0.5 text-[#c2beb6]">
                        {offer.fullPricePaise
                          ? formatInrFromPaise(offer.fullPricePaise)
                          : "Pending founder approval"}{" "}
                        · Advance sample in Test Mode
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#8b8d9c]">Merchant &amp; refund terms</dt>
                      <dd className="mt-0.5 text-[#c2beb6]">
                        {offer.legalMerchantName === "PENDING_FOUNDER_APPROVAL"
                          ? "Pending merchant approval (no live charges)"
                          : `${offer.legalMerchantName} · ${offer.refundCancellationPolicy}`}
                      </dd>
                    </div>
                  </dl>

                  {!offer.razorpayConfigured ? (
                    <p className="mt-2.5 rounded-lg border border-[rgba(229,133,123,0.35)] bg-[rgba(229,133,123,0.1)] p-2 text-[#f2aba3]">
                      Razorpay Test keys (`RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`) are not
                      configured yet. Your booking saves locally without charging.
                    </p>
                  ) : null}
                </div>
              ) : null}

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[rgba(244,241,234,0.14)] bg-[rgba(17,21,35,0.72)] p-3">
                <input
                  type="checkbox"
                  checked={form.termsAccepted}
                  onChange={(e) => updateField("termsAccepted", e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-[rgba(244,241,234,0.25)] bg-[#0b0e18] accent-[#c7a67b]"
                />
                <span className="text-xs leading-relaxed text-[#e2ded6]">
                  I accept the stated booking amount and merchant terms, and understand the
                  complete watch design stays unrevealed until launch.
                </span>
              </label>
            </div>

            <div aria-live="polite" className="min-h-4 space-y-1">
              {statusMessage ? (
                <p className="text-xs font-medium text-[#c7a67b]">{statusMessage}</p>
              ) : null}
              {errorMessage ? (
                <p className="text-xs font-medium text-[#e5857b]">{errorMessage}</p>
              ) : null}
            </div>

            <div className="flex items-center justify-between gap-4">
              <BackButton
                onClick={goBack}
                disabled={isProcessingCheckout}
                reducedMotion={reducedMotion}
              />
              <ContinueButton
                label={
                  amountDueDisplay
                    ? offer?.paymentMode === "test"
                      ? `Pay ${amountDueDisplay} (Test Mode)`
                      : `Pay ${amountDueDisplay}`
                    : "Pay Now"
                }
                onClick={handlePayNow}
                loading={isProcessingCheckout}
                reducedMotion={reducedMotion}
              />
            </div>
          </QuestionScene>
        ) : null}

        {showQuestionContent && scene === "verifying" ? (
          <QuestionScene
            sceneKey="verifying"
            labelledBy="scene-verifying-title"
            reducedMotion={reducedMotion}
          >
            <AnimatedHeadline
              id="scene-verifying-title"
              eyebrow="Payment verification"
              headline={
                form.bookingStatus === "CAPTURE_PENDING"
                  ? "Payment confirmation pending."
                  : "We’re confirming your payment."
              }
              subheadline={
                statusMessage ??
                "Please wait while our server verifies signature authenticity and captured status with Razorpay. Do not pay again until status is resolved."
              }
              reducedMotion={reducedMotion}
            />

            <div className="flex flex-wrap items-center gap-4 pt-2">
              {form.bookingId && form.bookingToken ? (
                <ContinueButton
                  label="Check Payment Status"
                  onClick={() =>
                    void syncBookingStatus(form.bookingId, form.bookingToken, true)
                  }
                  reducedMotion={reducedMotion}
                />
              ) : null}
              <BackButton
                onClick={() => jumpToScene("summary")}
                reducedMotion={reducedMotion}
              />
            </div>
          </QuestionScene>
        ) : null}

        {showQuestionContent && scene === "success" ? (
          <QuestionScene sceneKey="success" reducedMotion={reducedMotion}>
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
