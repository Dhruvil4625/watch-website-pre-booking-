"use client";

import { motion } from "motion/react";
import { getHeadlineVariants } from "@/lib/motion";

interface AnimatedHeadlineProps {
  id?: string;
  eyebrow?: string;
  personalizedName?: string;
  headline: React.ReactNode;
  subheadline?: string;
  reducedMotion: boolean;
  arrivalZoom?: boolean;
  as?: "h1" | "h2";
}

export function AnimatedHeadline({
  id,
  eyebrow,
  personalizedName,
  headline,
  subheadline,
  reducedMotion,
  arrivalZoom = false,
  as = "h1",
}: AnimatedHeadlineProps) {
  const variants = getHeadlineVariants(reducedMotion);
  const HeadingTag = as === "h2" ? motion.h2 : motion.h1;

  return (
    <div className="space-y-3">
      {eyebrow ? (
        <motion.p
          variants={variants}
          initial="initial"
          animate="animate"
          className="font-mono text-xs text-[#c7a67b]"
        >
          {eyebrow}
        </motion.p>
      ) : null}

      {personalizedName ? (
        <motion.p
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reducedMotion ? 0.14 : 0.42 }}
          className="text-base font-medium text-[#c7a67b] sm:text-lg"
        >
          {personalizedName}
        </motion.p>
      ) : null}

      {arrivalZoom && !reducedMotion ? (
        <div className="arrival-wrap">
          {as === "h2" ? (
            <h2
              id={id}
              className="arrival-zoom-out font-display text-3xl font-medium leading-[1.12] tracking-tight text-[#f4f1ea] drop-shadow-[0_2px_14px_rgba(11,14,24,0.85)] sm:text-4xl lg:text-5xl"
            >
              {headline}
            </h2>
          ) : (
            <h1
              id={id}
              className="arrival-zoom-out font-display text-3xl font-medium leading-[1.12] tracking-tight text-[#f4f1ea] drop-shadow-[0_2px_14px_rgba(11,14,24,0.85)] sm:text-4xl lg:text-5xl"
            >
              {headline}
            </h1>
          )}
        </div>
      ) : (
        <HeadingTag
          id={id}
          variants={variants}
          initial="initial"
          animate="animate"
          className="font-display text-3xl font-medium leading-[1.12] tracking-tight text-[#f4f1ea] drop-shadow-[0_2px_14px_rgba(11,14,24,0.85)] sm:text-4xl lg:text-5xl"
        >
          {headline}
        </HeadingTag>
      )}

      {subheadline ? (
        <motion.p
          variants={variants}
          initial="initial"
          animate="animate"
          className="max-w-xl text-sm leading-relaxed text-[#e2ded6] drop-shadow-[0_1px_10px_rgba(11,14,24,0.85)] sm:text-base"
        >
          {subheadline}
        </motion.p>
      ) : null}
    </div>
  );
}
