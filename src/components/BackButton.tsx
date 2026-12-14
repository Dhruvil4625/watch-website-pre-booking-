"use client";

import { ArrowLeft } from "lucide-react";
import { motion } from "motion/react";

interface BackButtonProps {
  onClick: () => void;
  disabled?: boolean;
  reducedMotion: boolean;
  label?: string;
}

export function BackButton({
  onClick,
  disabled = false,
  reducedMotion,
  label = "Back",
}: BackButtonProps) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      disabled={disabled}
      whileTap={reducedMotion || disabled ? undefined : { scale: 0.98 }}
      className="inline-flex min-h-12 items-center gap-2 rounded-lg border border-transparent px-4 py-3 text-sm font-medium text-[#c2beb6] transition-colors hover:border-[rgba(244,241,234,0.12)] hover:bg-[#111523] hover:text-[#f4f1ea] disabled:pointer-events-none disabled:opacity-40"
    >
      <ArrowLeft className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
      <span>{label}</span>
    </motion.button>
  );
}
