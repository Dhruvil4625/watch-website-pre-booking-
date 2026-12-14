"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import { motion, useMotionValue, useSpring } from "motion/react";
import { type PointerEvent } from "react";
import { useFinePointer } from "@/lib/client-stores";

interface ContinueButtonProps {
  label: string;
  onClick?: () => void;
  type?: "button" | "submit";
  disabled?: boolean;
  loading?: boolean;
  reducedMotion: boolean;
  showArrow?: boolean;
}

export function ContinueButton({
  label,
  onClick,
  type = "button",
  disabled = false,
  loading = false,
  reducedMotion,
  showArrow = true,
}: ContinueButtonProps) {
  const canHover = useFinePointer();
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const springX = useSpring(rawX, { stiffness: 260, damping: 24 });
  const springY = useSpring(rawY, { stiffness: 260, damping: 24 });

  const handlePointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (reducedMotion || !canHover || disabled || loading || e.pointerType !== "mouse") {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const offsetX = ((e.clientX - rect.left) / rect.width - 0.5) * 8;
    const offsetY = ((e.clientY - rect.top) / rect.height - 0.5) * 6;
    rawX.set(offsetX);
    rawY.set(offsetY);
  };

  const resetMagnet = () => {
    rawX.set(0);
    rawY.set(0);
  };

  const isDisabled = disabled || loading;

  return (
    <motion.button
      type={type}
      onClick={onClick}
      disabled={isDisabled}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetMagnet}
      style={reducedMotion || !canHover ? undefined : { x: springX, y: springY }}
      whileTap={reducedMotion || isDisabled ? undefined : { scale: 0.98 }}
      className="inline-flex min-h-12 items-center justify-center gap-2.5 rounded-lg bg-[#f4f1ea] px-6 py-3 text-sm font-medium text-[#0b0e18] transition-colors hover:bg-[#e6e1d7] disabled:cursor-not-allowed disabled:opacity-45"
    >
      <span>{loading ? "Reserving..." : label}</span>
      {loading ? (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin" strokeWidth={1.5} aria-hidden="true" />
      ) : showArrow ? (
        <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
      ) : null}
    </motion.button>
  );
}
