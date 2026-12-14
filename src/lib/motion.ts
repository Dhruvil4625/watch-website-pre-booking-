import type { Transition, Variants } from "motion/react";

/**
 * Single refined horological easing curve used consistently across GTC transitions.
 */
export const GTC_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const GTC_TRANSITION: Transition = {
  duration: 0.35,
  ease: GTC_EASE,
};

export const GTC_REDUCED_TRANSITION: Transition = {
  duration: 0.14,
  ease: "linear",
};

/**
 * Pure opacity fade so buttons and inputs stay completely stationary.
 */
export function getSceneVariants(reducedMotion: boolean): Variants {
  const transition = reducedMotion ? GTC_REDUCED_TRANSITION : GTC_TRANSITION;
  return {
    initial: { opacity: 0 },
    animate: { opacity: 1, transition },
    exit: { opacity: 0, transition: { duration: reducedMotion ? 0.1 : 0.22 } },
  };
}

export function getHeadlineVariants(reducedMotion: boolean): Variants {
  const transition = reducedMotion ? GTC_REDUCED_TRANSITION : GTC_TRANSITION;
  return {
    initial: { opacity: 0 },
    animate: { opacity: 1, transition },
  };
}

export function getCardStaggerVariants(reducedMotion: boolean): Variants {
  const transition = reducedMotion ? GTC_REDUCED_TRANSITION : GTC_TRANSITION;
  return {
    initial: { opacity: 0 },
    animate: { opacity: 1, transition },
  };
}
