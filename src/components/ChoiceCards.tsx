"use client";

import { Check } from "lucide-react";
import { motion } from "motion/react";
import { type KeyboardEvent, useRef } from "react";
import { getCardStaggerVariants } from "@/lib/motion";

export interface ChoiceCardOption<T extends string> {
  id: T;
  label: string;
  subtitle?: string;
  meta?: string;
  swatchHex?: string;
}

interface ChoiceCardsProps<T extends string> {
  error?: string;
  legend: string;
  options: readonly ChoiceCardOption<T>[];
  selectedId: T | null;
  onSelect: (id: T) => void;
  reducedMotion: boolean;
  columns?: 1 | 2 | 3;
}

export function ChoiceCards<T extends string>({
  error,
  legend,
  options,
  selectedId,
  onSelect,
  reducedMotion,
  columns = 3,
}: ChoiceCardsProps<T>) {
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const variants = getCardStaggerVariants(reducedMotion);

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      nextIndex = (index + 1) % options.length;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      nextIndex = (index - 1 + options.length) % options.length;
    }

    if (nextIndex !== null) {
      e.preventDefault();
      const targetOption = options[nextIndex];
      if (targetOption) {
        onSelect(targetOption.id);
        buttonRefs.current[nextIndex]?.focus();
      }
    }
  };

  const gridClass =
    columns === 2
      ? "grid-cols-1 sm:grid-cols-2"
      : columns === 1
        ? "grid-cols-1"
        : "grid-cols-1 sm:grid-cols-3";

  return (
    <div role="radiogroup" aria-invalid={Boolean(error)} aria-describedby={error ? "age-error" : undefined} aria-label={legend} className={`grid gap-3 ${gridClass}`}>
      {options.map((option, index) => {
        const isSelected = selectedId === option.id;

        return (
          <motion.button
            key={option.id}
            ref={(el) => {
              buttonRefs.current[index] = el;
            }}
            type="button"
            role="radio"
            tabIndex={isSelected || (!selectedId && index === 0) ? 0 : -1}
            aria-checked={isSelected}
            custom={index}
            variants={variants}
            initial="initial"
            animate="animate"
            whileHover={
              reducedMotion
                ? undefined
                : {
                    y: -2,
                    transition: { duration: 0.2 },
                  }
            }
            whileTap={reducedMotion ? undefined : { scale: 0.985 }}
            onClick={() => onSelect(option.id)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            className={`group relative flex min-h-16 flex-col justify-between rounded-xl border p-4 text-left backdrop-blur-md transition-colors sm:p-4 ${
              isSelected
                ? "border-[#c7a67b] bg-[rgba(23,28,46,0.88)]"
                : "border-[rgba(244,241,234,0.14)] bg-[rgba(17,21,35,0.72)] hover:border-[rgba(244,241,234,0.3)] hover:bg-[rgba(21,26,43,0.82)]"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {option.swatchHex ? (
                  <span
                    className="inline-block h-4 w-4 shrink-0 rounded-full border border-[rgba(244,241,234,0.25)]"
                    style={{ backgroundColor: option.swatchHex }}
                    aria-hidden="true"
                  />
                ) : null}
                <span className="text-base font-medium text-[#f4f1ea]">
                  {option.label}
                </span>
              </div>

              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                  isSelected
                    ? "border-[#c7a67b] bg-[#c7a67b] text-[#0b0e18]"
                    : "border-[rgba(244,241,234,0.2)] text-transparent"
                }`}
                aria-hidden="true"
              >
                <Check className="h-3.5 w-3.5" strokeWidth={2} />
              </span>
            </div>

            {option.subtitle ? (
              <p className="mt-2.5 text-xs leading-relaxed text-[#c2beb6]">
                {option.subtitle}
              </p>
            ) : null}

            {option.meta ? (
              <p className="mt-3 font-mono text-xs tabular-nums text-[#8b8d9c]">
                {option.meta}
              </p>
            ) : null}
          </motion.button>
        );
      })}
    </div>
  );
}
