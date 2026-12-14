"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { GTC_CONFIG } from "@/config/gtc";
import type { ReservationFormState, SceneId } from "@/types/reservation";

const MOTION_PREF_KEY = "gtc-motion-preference";


// --- OS prefers-reduced-motion detection (hydration-safe) ---

function subscribeOsReducedMotion(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getOsReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function useOsReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeOsReducedMotion,
    getOsReducedMotionSnapshot,
    () => false
  );
}

// --- Reduced motion preference (localStorage-backed) ---

let memoryPreference: boolean | null = null;
const motionListeners = new Set<() => void>();

function subscribeMotionPref(callback: () => void): () => void {
  motionListeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key === MOTION_PREF_KEY || e.key === null) {
      memoryPreference = null;
      callback();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    motionListeners.delete(callback);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function getMotionPrefSnapshot(): boolean | null {
  if (typeof window === "undefined") return null;
  try {
    if (memoryPreference !== null) return memoryPreference;
    const raw = window.localStorage.getItem(MOTION_PREF_KEY);
    if (raw === "reduced") return true;
    if (raw === "full") return false;
  } catch {
    // Ignore storage errors.
  }
  return null;
}

export function useMotionOverride(): [boolean | null, (reduced: boolean) => void] {
  const value = useSyncExternalStore(
    subscribeMotionPref,
    getMotionPrefSnapshot,
    () => null
  );

  const setOverride = useCallback((reduced: boolean) => {
    try {
      memoryPreference = reduced;
      window.localStorage.setItem(MOTION_PREF_KEY, reduced ? "reduced" : "full");
    } catch {
      // Ignore storage errors.
    }
    motionListeners.forEach((listener) => listener());
  }, []);

  return [value, setOverride];
}

// Unsubmitted details never leave this React tree.
const initialDraft: { scene: SceneId; form: ReservationFormState } = {
  scene: "opening",
  form: GTC_CONFIG.initialFormState,
};

export function useReservationDraft() {
  const [draft, updateDraft] = useState(initialDraft);
  return { draft, updateDraft };
}
