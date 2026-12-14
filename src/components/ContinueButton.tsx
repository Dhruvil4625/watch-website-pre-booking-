"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import { motion } from "motion/react";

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
  const isDisabled = disabled || loading;

  return (
    <motion.button
      type={type}
      onClick={onClick}
      disabled={isDisabled}
      whileTap={reducedMotion || isDisabled ? undefined : { scale: 0.99 }}
      className="inline-flex min-h-12 items-center justify-center gap-2.5 rounded-lg bg-[#f4f1ea] px-6 py-3 text-sm font-medium text-[#0b0e18] transition-colors hover:bg-[#e6e1d7] disabled:cursor-not-allowed disabled:opacity-45"
    >
      <span>{loading ? "Submitting..." : label}</span>
      {loading ? (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin" strokeWidth={1.5} aria-hidden="true" />
      ) : showArrow ? (
        <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
      ) : null}
    </motion.button>
  );
}
