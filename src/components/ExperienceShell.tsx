"use client";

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
  onInputFocusChange: (focused: boolean) => void;
  onToggleReducedMotion: () => void;
  onPointerChange: (x: number, y: number) => void;
  onDragLookChange: (yawOffset: number, pitchOffset: number) => void;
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
  onInputFocusChange,
  onToggleReducedMotion,
  onPointerChange,
  onDragLookChange,
  stageSlot,
  glimpseSlot,
  children,
}: ExperienceShellProps) {
  const finePointer = useFinePointer();
  const dragOriginRef = useRef<{ x: number; y: number; pointerType: string } | null>(
    null
  );

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (reducedMotion || isInputFocused || isInteractiveElement(e.target)) {
      dragOriginRef.current = null;
      return;
    }
    dragOriginRef.current = {
      x: e.clientX,
      y: e.clientY,
      pointerType: e.pointerType,
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (reducedMotion || isInputFocused) return;

    if (dragOriginRef.current) {
      const dx = e.clientX - dragOriginRef.current.x;
      const dy = e.clientY - dragOriginRef.current.y;

      if (
        dragOriginRef.current.pointerType === "touch" &&
        Math.abs(dy) > Math.abs(dx) * 1.4 &&
        Math.abs(dy) > 12
      ) {
        dragOriginRef.current = null;
        onDragLookChange(0, 0);
        return;
      }

      const yaw = Math.max(-12, Math.min(12, -(dx / 24)));
      const pitch = Math.max(-6, Math.min(6, dy / 32));
      onDragLookChange(yaw, pitch);
      return;
    }

    if (!finePointer || e.pointerType !== "mouse") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    onPointerChange(nx, ny);
  };

  const clearPointerAndDrag = () => {
    dragOriginRef.current = null;
    onDragLookChange(0, 0);
    onPointerChange(0, 0);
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
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={() => {
        dragOriginRef.current = null;
        onDragLookChange(0, 0);
      }}
      onPointerCancel={() => {
        dragOriginRef.current = null;
        onDragLookChange(0, 0);
      }}
      onPointerLeave={clearPointerAndDrag}
      className="relative flex min-h-[100dvh] flex-col justify-between text-[#f4f1ea]"
    >
      {/* Full-viewport 360° Gujarat Panorama Stage (or branded fallback) */}
      {stageSlot}

      {/* Discreet Perimeter Header */}
      <header className="relative z-10 w-full">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-4 sm:px-8 sm:py-5">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[rgba(199,166,123,0.45)] bg-[rgba(11,14,24,0.55)] font-mono text-xs font-medium text-[#c7a67b] backdrop-blur-sm">
              G
            </span>
            <div className="leading-tight">
              <p className="text-sm font-medium tracking-wide text-[#f4f1ea]">
                {GTC_CONFIG.brand.shortName}
              </p>
              <p className="hidden text-xs text-[#e2ded6] sm:block">
                {GTC_CONFIG.brand.fullName}
              </p>
            </div>
          </div>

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
        className={`relative z-10 mx-auto flex w-full flex-1 flex-col px-5 py-4 sm:px-8 sm:py-8 ${
          glimpseSlot ? "max-w-5xl" : "max-w-2xl"
        }`}
      >
        {glimpseSlot ? (
          <div className="my-auto grid w-full grid-cols-1 items-center gap-6 py-2 lg:grid-cols-12 lg:gap-10">
            <div className="order-1 lg:order-2 lg:col-span-5">{glimpseSlot}</div>
            <div className="order-2 lg:order-1 lg:col-span-7">{children}</div>
          </div>
        ) : (
          <div className="my-auto w-full py-2">{children}</div>
        )}
      </main>

      {/* Discreet Perimeter Footer */}
      <footer className="relative z-10 w-full">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4 text-xs text-[#d0ccc4] sm:px-8">
          <span>
            {GTC_CONFIG.brand.fullName} {GTC_CONFIG.brand.location}
          </span>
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
