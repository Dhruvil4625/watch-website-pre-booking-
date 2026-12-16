"use client";

import Image from "next/image";
import Link from "next/link";
import {
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
  useRef,
} from "react";
import { ProgressIndicator } from "@/components/ProgressIndicator";
import { ReducedMotionToggle } from "@/components/ReducedMotionToggle";
import { GTC_CONFIG } from "@/config/gtc";
import { useFinePointer } from "@/lib/client-stores";

interface ExperienceShellProps {
  currentStep: number;
  totalSteps: number;
  showProgress: boolean;
  reducedMotion: boolean;
  isOsMotionDefault?: boolean;
  isInputFocused: boolean;
  inertBackground?: boolean;
  onInputFocusChange: (focused: boolean) => void;
  onToggleReducedMotion: () => void;
  onBrandClick?: () => void;
  stageSlot: ReactNode;
  glimpseSlot?: ReactNode;
  children: ReactNode;
}

function isInteractiveElement(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      'input, textarea, select, button, a, label, [role="radio"], [role="button"], [contenteditable="true"]'
    )
  );
}

export function ExperienceShell({
  currentStep,
  totalSteps,
  showProgress,
  reducedMotion,
  isOsMotionDefault = false,
  isInputFocused,
  inertBackground = false,
  onInputFocusChange,
  onToggleReducedMotion,
  onBrandClick,
  stageSlot,
  glimpseSlot,
  children,
}: ExperienceShellProps) {
  const finePointer = useFinePointer();
  const dragOriginRef = useRef<{ x: number; y: number } | null>(null);

  // Update only the backdrop. The form never re-renders on pointer movement.
  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (reducedMotion || isInputFocused) return;
    const drag = dragOriginRef.current;
    if (!drag && (!finePointer || event.pointerType !== "mouse")) return;
    const x = event.clientX / window.innerWidth;
    const y = event.clientY / window.innerHeight;
    const clamp = (n: number) => Math.max(-1, Math.min(1, n));
    const offsetX = drag ? clamp((event.clientX - drag.x) / 160) : 0.5 - x;
    const offsetY = drag ? clamp((event.clientY - drag.y) / 160) : 0.5 - y;
    const style = event.currentTarget.style;
    style.setProperty("--look-x", offsetX * 2.4 + "%");
    style.setProperty("--look-y", offsetY * 2 + "%");
    style.setProperty("--light-x", x * 100 + "%");
    style.setProperty("--light-y", y * 100 + "%");
  };

  const clearPointer = (event: PointerEvent<HTMLDivElement>) => {
    dragOriginRef.current = null;
    if (isInputFocused) return;
    for (const name of ["--look-x", "--look-y", "--light-x", "--light-y"]) {
      event.currentTarget.style.removeProperty(name);
    }
  };

  const handleFocusCapture = (e: FocusEvent<HTMLElement>) => {
    if (e.target instanceof HTMLElement && e.target.matches("input, textarea, select")) {
      onInputFocusChange(true);
    }
  };

  const handleBlurCapture = (e: FocusEvent<HTMLElement>) => {
    if (e.target instanceof HTMLElement && e.target.matches("input, textarea, select")) {
      const nextTarget = e.relatedTarget;
      const stillInInput =
        nextTarget instanceof HTMLElement &&
        nextTarget.matches("input, textarea, select");
      if (!stillInInput) {
        onInputFocusChange(false);
      }
    }
  };

  return (
    <div
      onPointerDown={event => {
        if (reducedMotion || isInputFocused || isInteractiveElement(event.target)) return;
        dragOriginRef.current = { x: event.clientX, y: event.clientY };
        handlePointerMove(event);
      }}
      onPointerMove={handlePointerMove}
      onPointerUp={event => { if (dragOriginRef.current) clearPointer(event); }}
      onPointerCancel={clearPointer}
      onPointerLeave={clearPointer}
      inert={inertBackground || undefined}
      data-motion={reducedMotion ? "reduced" : "full"}
      className="booking-world relative flex min-h-[100dvh] flex-col justify-between text-[#f4f1ea]"
    >
      {stageSlot}

      {/* Discreet Perimeter Header */}
      <header
        className={`relative z-10 w-full transition-opacity duration-300 ${
          inertBackground ? "opacity-0" : "opacity-100"
        }`}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-4 sm:px-8 sm:py-5">
          <Link
            href="/"
            onClick={(e) => {
              if (onBrandClick) {
                e.preventDefault();
                onBrandClick();
              }
            }}
            aria-label="GTC — Gujarat Time Watch Company home"
            className="group flex items-center gap-2.5 rounded-lg transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c7a67b]"
          >
            <span className="inline-flex h-8 items-center justify-center rounded-md border border-[rgba(199,166,123,0.38)] bg-[rgba(11,14,24,0.62)] px-1.5 py-1 backdrop-blur-sm sm:h-9">
              <Image
                src={GTC_CONFIG.brand.logoUrl}
                alt="GTC official crest"
                width={512}
                height={391}
                unoptimized
                priority
                className="h-full w-auto object-contain"
              />
            </span>
            <div className="leading-tight">
              <p className="text-sm font-medium tracking-wide text-[#f4f1ea]">
                {GTC_CONFIG.brand.shortName}
              </p>
              <p className="hidden text-xs text-[#e2ded6] sm:block">
                {GTC_CONFIG.brand.fullName}
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-2.5 sm:gap-4">
            {showProgress ? (
              <ProgressIndicator
                currentStep={currentStep}
                totalSteps={totalSteps}
                reducedMotion={reducedMotion}
              />
            ) : null}
            <ReducedMotionToggle
              reducedMotion={reducedMotion}
              isOsDefault={isOsMotionDefault}
              onToggle={onToggleReducedMotion}
            />
          </div>
        </div>
      </header>

      {/* Accessible Foreground HTML Layer */}
      <main
        onFocusCapture={handleFocusCapture}
        onBlurCapture={handleBlurCapture}
        className="booking-layout relative z-10 mx-auto flex w-full max-w-6xl flex-1 items-center gap-6 px-5 py-6 sm:px-8 lg:gap-12"
      >
        <div className="w-full min-w-0 lg:w-[54%]">{children}</div>
        {glimpseSlot && <div className="booking-detail min-w-0 flex-1">{glimpseSlot}</div>}
      </main>

      {/* Discreet Perimeter Footer */}
      <footer
        className={`relative z-10 w-full transition-opacity duration-300 ${
          inertBackground ? "opacity-0" : "opacity-100"
        }`}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4 text-xs text-[#d0ccc4] sm:px-8">
          <Link
            href="/"
            onClick={(e) => {
              if (onBrandClick) {
                e.preventDefault();
                onBrandClick();
              }
            }}
            className="inline-flex items-center gap-2 transition-colors hover:text-[#f4f1ea]"
          >
            <Image
              src={GTC_CONFIG.brand.logoUrl}
              alt=""
              width={512}
              height={391}
              unoptimized
              className="h-4 w-auto object-contain opacity-90"
            />
            <span>
              {GTC_CONFIG.brand.fullName} {GTC_CONFIG.brand.location}
            </span>
          </Link>
          <Link
            href="/privacy"
            className="text-[#f4f1ea] underline underline-offset-4 transition-colors hover:text-[#c7a67b]"
          >
            Privacy Notice
          </Link>
        </div>
      </footer>
    </div>
  );
}
