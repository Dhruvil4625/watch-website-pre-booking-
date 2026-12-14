"use client";

import { useCallback, useSyncExternalStore } from "react";
import { GTC_CONFIG } from "@/config/gtc";
import type { ReservationFormState, SceneId } from "@/types/reservation";

const MOTION_PREF_KEY = "gtc-motion-preference";
const DRAFT_STORAGE_KEY = "gtc-preorder-draft-v2";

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

// --- Reduced motion preference (localStorage-backed) ---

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

// --- Session draft store (persists scene + form across page refresh) ---

export interface ReservationDraft {
  scene: SceneId;
  form: ReservationFormState;
}

const DEFAULT_DRAFT: ReservationDraft = {
  scene: "opening",
  form: GTC_CONFIG.initialFormState,
};

let draftMemoryCache: ReservationDraft | null = null;
const draftListeners = new Set<() => void>();

function readDraftFromSession(): ReservationDraft {
  if (draftMemoryCache) return draftMemoryCache;
  if (typeof window === "undefined") return DEFAULT_DRAFT;

  try {
    const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) {
      draftMemoryCache = DEFAULT_DRAFT;
      return draftMemoryCache;
    }
    const parsed = JSON.parse(raw) as {
      scene?: SceneId;
      form?: Partial<ReservationFormState>;
    };
    const validScene =
      parsed.scene && GTC_CONFIG.sceneOrder.includes(parsed.scene)
        ? parsed.scene
        : "opening";

    draftMemoryCache = {
      scene: validScene,
      form: {
        ...GTC_CONFIG.initialFormState,
        ...(parsed.form ?? {}),
      },
    };
    return draftMemoryCache;
  } catch {
    draftMemoryCache = DEFAULT_DRAFT;
    return draftMemoryCache;
  }
}

function subscribeDraft(callback: () => void): () => void {
  draftListeners.add(callback);
  return () => {
    draftListeners.delete(callback);
  };
}

export function useReservationDraft() {
  const draft = useSyncExternalStore(
    subscribeDraft,
    readDraftFromSession,
    () => DEFAULT_DRAFT
  );

  const updateDraft = useCallback(
    (updater: (prev: ReservationDraft) => ReservationDraft) => {
      const current = readDraftFromSession();
      const next = updater(current);
      draftMemoryCache = next;
      try {
        window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors.
      }
      draftListeners.forEach((listener) => listener());
    },
    []
  );

  const clearDraft = useCallback(() => {
    draftMemoryCache = DEFAULT_DRAFT;
    try {
      window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
    draftListeners.forEach((listener) => listener());
  }, []);

  return { draft, updateDraft, clearDraft };
}
