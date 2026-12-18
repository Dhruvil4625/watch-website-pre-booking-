"use client";

import { motion } from "motion/react";
import { type ReactNode, useEffect, useRef } from "react";
import { getSceneVariants } from "@/lib/motion";

interface QuestionSceneProps {
  sceneKey: string;
  labelledBy?: string;
  reducedMotion: boolean;
  children: ReactNode;
}

export function QuestionScene({
  sceneKey,
  labelledBy,
  reducedMotion,
  children,
}: QuestionSceneProps) {
  const variants = getSceneVariants(reducedMotion);
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (sceneKey === "opening") return;
    sectionRef.current?.focus({ preventScroll: true });
  }, [sceneKey]);

  return (
    <motion.section
      ref={sectionRef}
      key={sceneKey}
      tabIndex={-1}
      aria-labelledby={labelledBy}
      variants={variants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="w-full space-y-6 outline-none sm:space-y-8"
    >
      {children}
    </motion.section>
  );
}
