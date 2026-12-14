"use client";

import { useCallback, useSyncExternalStore } from "react";
import { GTC_CONFIG } from "@/config/gtc";
import type { ReservationFormState, SceneId } from "@/types/reservation";

const MOTION_PREF_KEY = "gtc-motion-preference";
const RECOVERY_SESSION_KEY = "gtc-booking-recovery-v1";

// --- Fine pointer detection (hover + fine mouse) ---

function subscribeFinePointer(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getFinePointerSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

export function useFinePointer(): boolean {
  return useSyncExternalStore(
    subscribeFinePointer,
    getFinePointerSnapshot,
    () => false
  );
}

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

// --- WebGL support detection ---

let cachedWebGLSupport: boolean | null = null;

function getWebGLSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  if (cachedWebGLSupport !== null) return cachedWebGLSupport;
  try {
    const canvas = document.createElement("canvas");
    cachedWebGLSupport = Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl"))
    );
  } catch {
    cachedWebGLSupport = false;
  }
  return cachedWebGLSupport;
}

export function useWebGLAvailable(): boolean {
  return useSyncExternalStore(
    () => () => {},
    getWebGLSnapshot,
    () => false
  );
}

// --- Reduced motion preference (localStorage-backed user choice) ---

const motionListeners = new Set<() => void>();

function subscribeMotionPref(callback: () => void): () => void {
  motionListeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key === MOTION_PREF_KEY) callback();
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
      window.localStorage.setItem(MOTION_PREF_KEY, reduced ? "reduced" : "full");
    } catch {
      // Ignore storage errors.
    }
    motionListeners.forEach((listener) => listener());
  }, []);

  return [value, setOverride];
}

// --- In-memory draft store + opaque non-PII booking session recovery ---

export interface ReservationDraft {
  scene: SceneId;
  form: ReservationFormState;
}

export interface OpaqueBookingSession {
  bookingId: string;
  bookingToken: string;
}

const DEFAULT_DRAFT: ReservationDraft = {
  scene: "opening",
  form: GTC_CONFIG.initialFormState,
};

let draftMemoryCache: ReservationDraft = DEFAULT_DRAFT;
const draftListeners = new Set<() => void>();

function readDraftSnapshot(): ReservationDraft {
  return draftMemoryCache;
}

function subscribeDraft(callback: () => void): () => void {
  draftListeners.add(callback);
  return () => {
    draftListeners.delete(callback);
  };
}

export function saveOpaqueBookingRecovery(session: OpaqueBookingSession): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      RECOVERY_SESSION_KEY,
      JSON.stringify({
        bookingId: session.bookingId,
        bookingToken: session.bookingToken,
      })
    );
  } catch {
    // Ignore sessionStorage errors cleanly.
  }
}

export function readOpaqueBookingRecovery(): OpaqueBookingSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(RECOVERY_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OpaqueBookingSession>;
    if (parsed.bookingId && parsed.bookingToken) {
      return {
        bookingId: parsed.bookingId,
        bookingToken: parsed.bookingToken,
      };
    }
  } catch {
    // Ignore storage corruption cleanly.
  }
  return null;
}

export function clearOpaqueBookingRecovery(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(RECOVERY_SESSION_KEY);
  } catch {
    // Ignore storage errors cleanly.
  }
}

export function useReservationDraft() {
  const draft = useSyncExternalStore(
    subscribeDraft,
    readDraftSnapshot,
    () => DEFAULT_DRAFT
  );

  const updateDraft = useCallback(
    (updater: (prev: ReservationDraft) => ReservationDraft) => {
      draftMemoryCache = updater(draftMemoryCache);
      draftListeners.forEach((listener) => listener());
    },
    []
  );

  const clearDraft = useCallback(() => {
    draftMemoryCache = {
      scene: "opening",
      form: GTC_CONFIG.initialFormState,
    };
    clearOpaqueBookingRecovery();
    draftListeners.forEach((listener) => listener());
  }, []);

  return { draft, updateDraft, clearDraft };
}
