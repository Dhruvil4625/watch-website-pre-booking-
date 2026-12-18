"use client";

import gsap from "gsap";
import { FastForward, Volume2, VolumeX } from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import {
  startSynchronizedTitleClock,
  type TitleClockController,
} from "@/lib/title-audio";

export interface CinematicTitleConfig {
  id: string;
  /** Primary segment ("Discover Your" in wave mode; Part 1 hero "Time" in hero-shift mode) */
  primaryText: string;
  /** Secondary/accent segment ("Time" in wave mode; Part 2 "From Gujarat Time Company." in hero-shift mode) */
  accentText: string;
  /** Reveal style: continuous single-phrase wave, or two-act full-screen hero -> shift left */
  revealMode?: "wave" | "hero-shift";
  /** Audio cue URL (played from t=0 if sound is enabled) */
  audioUrl?: string;
  /** Total timeline duration in seconds (default exact 5.20s synchronized sequence) */
  durationSeconds?: number;
}

interface CinematicTitleOverlayProps {
  config: CinematicTitleConfig;
  visitorName?: string;
  soundEnabled: boolean;
  reducedMotion: boolean;
  onToggleSound: () => void;
  onComplete: (skipped: boolean) => void;
}

interface WordToken {
  text: string;
  isAccent: boolean;
  isSpace: boolean;
  graphemes: { char: string; visibleIndex: number }[];
}

function segmentGraphemes(text: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const seg = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    return Array.from(seg.segment(text), (s) => s.segment);
  }
  return Array.from(text);
}

function tokenizeSegment(
  raw: string,
  isAccent: boolean,
  counter: { value: number }
): WordToken[] {
  return raw
    .split(/(\s+)/)
    .filter((p) => p.length > 0)
    .map((part) => {
      if (/^\s+$/.test(part)) {
        return { text: part, isAccent, isSpace: true, graphemes: [] };
      }
      const chars = segmentGraphemes(part).map((char) => ({
        char,
        visibleIndex: counter.value++,
      }));
      return { text: part, isAccent, isSpace: false, graphemes: chars };
    });
}

function splitCompanionMobileLines(text: string): [string, string] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) return [text.trim(), ""];
  if (words.length === 4 && words[3].toLowerCase().startsWith("company")) {
    return [words.slice(0, 3).join(" "), words[3]];
  }
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
}

function buildSegmentedTokens(primaryRaw: string, accentRaw: string) {
  const desktopCounter = { value: 0 };
  const desktopTokens = [
    ...tokenizeSegment(primaryRaw, false, desktopCounter),
    ...(primaryRaw && accentRaw
      ? [{ text: " ", isAccent: false, isSpace: true, graphemes: [] }]
      : []),
    ...tokenizeSegment(accentRaw, true, desktopCounter),
  ];

  // Wave-mode portrait stacking ("Discover" / "Your Time")
  const primaryWords = primaryRaw.trim().split(/\s+/).filter(Boolean);
  const portraitFirstWord =
    primaryWords.length > 1 && primaryRaw === "Discover Your"
      ? "Discover"
      : primaryRaw;
  const portraitSecondPrefix =
    primaryWords.length > 1 && primaryRaw === "Discover Your" ? "Your " : "";

  const mobileCounter = { value: 0 };
  const mobileLine1 = tokenizeSegment(portraitFirstWord, false, mobileCounter);
  const mobileLine2 = [
    ...tokenizeSegment(portraitSecondPrefix, false, mobileCounter),
    ...tokenizeSegment(accentRaw, true, mobileCounter),
  ];

  // Hero-shift mode tokens keep Part 1 and Part 2 indices independent per act
  const heroCounter = { value: 0 };
  const heroTokens = tokenizeSegment(primaryRaw, true, heroCounter);

  const companionDesktopCounter = { value: 0 };
  const companionDesktopTokens = tokenizeSegment(
    accentRaw,
    false,
    companionDesktopCounter
  );

  const [compLine1Text, compLine2Text] = splitCompanionMobileLines(accentRaw);
  const companionMobileCounter = { value: 0 };
  const companionMobileLine1 = tokenizeSegment(
    compLine1Text,
    false,
    companionMobileCounter
  );
  const companionMobileLine2 = tokenizeSegment(
    compLine2Text,
    false,
    companionMobileCounter
  );

  return {
    desktopTokens,
    mobileLine1,
    mobileLine2,
    heroTokens,
    companionDesktopTokens,
    companionMobileLine1,
    companionMobileLine2,
    compLine1Text,
    compLine2Text,
  };
}

function isLowPowerDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const cores = navigator.hardwareConcurrency ?? 8;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } })
    .connection;
  return cores <= 4 || Boolean(conn?.saveData);
}

function applyLetterWaveToTimeline(
  tl: gsap.core.Timeline,
  glyphs: HTMLSpanElement[],
  waveStart: number,
  waveSpan: number,
  letterDur: number,
  useBlur: boolean,
  singleFallbackSec: number,
  startY = "0.51em",
  startRotateY = -67
) {
  const N = glyphs.length;
  const opacityDur = letterDur * 0.75;

  glyphs.forEach((el, idx) => {
    const startSec =
      N > 1 ? waveStart + (waveSpan * idx) / (N - 1) : singleFallbackSec;

    gsap.set(el, {
      opacity: 0,
      y: startY,
      rotationY: startRotateY,
      scale: 0.80,
      filter: useBlur ? "blur(4px)" : "none",
      textShadow: "0 0 18px rgba(244, 203, 130, 0.46)",
      transformPerspective: 1000,
      transformOrigin: "50% 62%",
    });

    tl.to(
      el,
      {
        y: 0,
        rotationY: 0,
        scale: 1,
        filter: "blur(0px)",
        textShadow: "0 0 0px rgba(244, 203, 130, 0)",
        duration: letterDur,
        ease: "power1.out",
      },
      startSec
    );
    tl.set(el, { filter: "none" }, startSec + letterDur);

    tl.to(
      el,
      {
        opacity: 1,
        duration: opacityDur,
        ease: "power1.out",
      },
      startSec
    );
  });
}

export function CinematicTitleOverlay({
  config,
  visitorName,
  soundEnabled,
  reducedMotion,
  onToggleSound,
  onComplete,
}: CinematicTitleOverlayProps) {
  const isClient = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const revealMode = config.revealMode ?? "wave";
  const isHeroShift = revealMode === "hero-shift";

  const safeName = (visitorName || "Guest").trim();
  const primaryText = config.primaryText.replace("{name}", safeName);
  const accentText = config.accentText.replace("{name}", safeName);
  const fullAccessibleTitle = `${primaryText} ${accentText}`.trim();

  const totalDuration = config.durationSeconds ?? 5.2;
  const timeScale = totalDuration / 5.2;

  const tokens = useMemo(
    () => buildSegmentedTokens(primaryText, accentText),
    [primaryText, accentText]
  );

  const [isPortrait, setIsPortrait] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 640 : false
  );
  const [fontSizePx, setFontSizePx] = useState<number>(64);
  const [readyToShow, setReadyToShow] = useState(false);

  const scrimRef = useRef<HTMLDivElement>(null);
  const phraseRef = useRef<HTMLDivElement>(null);
  const heroPartRef = useRef<HTMLSpanElement>(null);
  const heroDividerRef = useRef<HTMLSpanElement>(null);
  const companionPartRef = useRef<HTMLDivElement>(null);
  const lineMeasureRef = useRef<HTMLDivElement>(null);
  const line2MeasureRef = useRef<HTMLDivElement>(null);
  const completedRef = useRef(false);
  const abortedRef = useRef(false);
  const initialSoundRef = useRef(soundEnabled);
  const clockRef = useRef<TitleClockController | null>(null);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    initialSoundRef.current = soundEnabled;
    // Intentionally sync only when starting a new title config ID
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.id]);

  const finishOnce = useCallback((skipped = false) => {
    if (completedRef.current) return;
    completedRef.current = true;
    abortedRef.current = true;
    clockRef.current?.stopAndFade();
    onCompleteRef.current(skipped);
  }, []);

  const handleSkip = useCallback(() => {
    finishOnce(true);
  }, [finishOnce]);

  useEffect(() => {
    clockRef.current?.setMuted(!soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleSkip();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSkip]);

  useEffect(() => {
    if (!isClient) return;
    abortedRef.current = false;
    completedRef.current = false;
    let rafId = 0;
    let tl: gsap.core.Timeline | null = null;
    let reducedTimer: ReturnType<typeof setTimeout> | null = null;

    const setup = async () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const portrait = vw < 640;
      setIsPortrait(portrait);

      if (document.fonts?.ready) {
        await Promise.race([
          document.fonts.ready,
          new Promise<void>((res) => setTimeout(res, 500)),
        ]);
      }
      if (abortedRef.current) return;

      let computedSize = isHeroShift
        ? portrait
          ? vw * 0.088
          : vw * 0.056
        : portrait
          ? vw * 0.135
          : vw * 0.104;

      const maxTargetW = isHeroShift
        ? portrait
          ? vw * 0.88
          : vw * 0.82
        : portrait
          ? vw * 0.88
          : vw * 0.80;

      const measureEl = lineMeasureRef.current;
      const measureEl2 = line2MeasureRef.current;
      if (measureEl) {
        measureEl.style.fontSize = `${computedSize}px`;
        if (measureEl2) measureEl2.style.fontSize = `${computedSize}px`;

        const w1 = measureEl.getBoundingClientRect().width;
        const w2 =
          !isHeroShift && portrait && measureEl2
            ? measureEl2.getBoundingClientRect().width
            : 0;
        const maxW = Math.max(w1, w2);
        if (maxW > maxTargetW && maxW > 0) {
          computedSize = Math.floor(computedSize * (maxTargetW / maxW));
        }

        const heightLines = isHeroShift ? (portrait ? 2.1 : 1.25) : portrait ? 2.15 : 1.2;
        const maxHeightPx = portrait ? vh * 0.32 : vh * 0.45;
        if (computedSize * heightLines > maxHeightPx) {
          computedSize = Math.floor(maxHeightPx / heightLines);
        }
      }

      const finalPx = Math.max(isHeroShift ? 18 : 24, Math.round(computedSize));
      setFontSizePx(finalPx);
      if (phraseRef.current) {
        phraseRef.current.style.fontSize = `${finalPx}px`;
      }

      const heroWordEls = Array.from(
        heroPartRef.current?.querySelectorAll<HTMLSpanElement>(":scope > span") ?? []
      );

      // Reset inline transforms on settled hero-shift containers before reading live final box
      if (heroPartRef.current) {
        gsap.set(heroPartRef.current, { clearProps: "transform,opacity,letterSpacing" });
      }
      if (heroWordEls.length > 0) {
        gsap.set(heroWordEls, { clearProps: "columnGap" });
      }
      if (heroDividerRef.current) {
        gsap.set(heroDividerRef.current, { clearProps: "transform,opacity" });
      }
      if (companionPartRef.current) {
        gsap.set(companionPartRef.current, { clearProps: "transform,opacity" });
      }

      await new Promise<void>((res) =>
        requestAnimationFrame(() => requestAnimationFrame(() => res()))
      );
      if (abortedRef.current) return;

      const allGlyphs = Array.from(
        phraseRef.current?.querySelectorAll<HTMLSpanElement>("[data-gtc-glyph]") ?? []
      );
      const heroGlyphs = Array.from(
        phraseRef.current?.querySelectorAll<HTMLSpanElement>(
          '[data-gtc-part="hero"] [data-gtc-glyph]'
        ) ?? []
      );
      const companionGlyphs = Array.from(
        phraseRef.current?.querySelectorAll<HTMLSpanElement>(
          '[data-gtc-part="companion"] [data-gtc-glyph]'
        ) ?? []
      );

      if (reducedMotion) {
        if (scrimRef.current) gsap.set(scrimRef.current, { opacity: 1 });
        if (phraseRef.current) gsap.set(phraseRef.current, { opacity: 1 });
        if (heroPartRef.current) {
          gsap.set(heroPartRef.current, {
            x: 0,
            y: 0,
            scale: 1,
            letterSpacing: "0.01em",
            opacity: 1,
          });
        }
        if (heroDividerRef.current) gsap.set(heroDividerRef.current, { opacity: 1, scaleY: 1 });
        if (companionPartRef.current) gsap.set(companionPartRef.current, { opacity: 1 });
        for (const el of allGlyphs) {
          gsap.set(el, {
            opacity: 1,
            y: 0,
            rotationY: 0,
            scale: 1,
            filter: "none",
            textShadow: "none",
          });
        }
        setReadyToShow(true);
        reducedTimer = setTimeout(() => {
          finishOnce();
        }, 1600);
        return;
      }

      const useBlur = !isLowPowerDevice();
      tl = gsap.timeline({ paused: true });

      const tScrimInEnd = 0.40 * timeScale;
      if (scrimRef.current) {
        tl.fromTo(
          scrimRef.current,
          { opacity: 0 },
          { opacity: 1, duration: tScrimInEnd, ease: "power1.out" },
          0
        );
      }

      if (isHeroShift && heroPartRef.current) {
        // Compute exact translation & scale from Part 1's final left slot to full-screen center
        const r1 = heroPartRef.current.getBoundingClientRect();
        const heroTargetW = portrait ? vw * 0.78 : vw * 0.66;
        const maxScaleW = r1.width > 0 ? heroTargetW / r1.width : 2.6;
        const maxScaleH = r1.height > 0 ? (vh * 0.42) / r1.height : 2.6;
        const heroScale = Math.max(1.75, Math.min(4.2, maxScaleW, maxScaleH));
        const heroX = vw / 2 - (r1.left + r1.width / 2);
        const heroY = vh / 2 - (r1.top + r1.height / 2);

        // Act I starting posture: "Time" alone centered, large & slightly expanded, companion invisible
        gsap.set(heroPartRef.current, {
          x: heroX,
          y: heroY,
          scale: heroScale,
          transformOrigin: "50% 50%",
        });
        if (heroWordEls.length > 0) {
          gsap.set(heroWordEls, { columnGap: "0.09em" });
        }

        if (heroDividerRef.current) {
          gsap.set(heroDividerRef.current, {
            opacity: 0,
            scaleY: 0.25,
            transformOrigin: "50% 50%",
          });
        }
        if (companionPartRef.current) {
          gsap.set(companionPartRef.current, { opacity: 1 });
        }

        // 0.30-1.26s: Act I — "Time" letters emerge center screen while Part 2 stays invisible
        applyLetterWaveToTimeline(
          tl,
          heroGlyphs,
          0.30 * timeScale,
          0.50 * timeScale,
          0.46 * timeScale,
          useBlur,
          0.55 * timeScale,
          "0.42em",
          -56
        );

        // 1.95-2.60s: Gradually narrow, shrink down, and shift smoothly to the left side
        tl.to(
          heroPartRef.current,
          {
            x: 0,
            y: 0,
            scale: 1,
            duration: 0.65 * timeScale,
            ease: "power3.inOut",
          },
          1.95 * timeScale
        );
        if (heroWordEls.length > 0) {
          tl.to(
            heroWordEls,
            {
              columnGap: "0em",
              duration: 0.65 * timeScale,
              ease: "power3.inOut",
            },
            1.95 * timeScale
          );
        }

        // Subtle gold vertical rule blooms right as Part 1 settles left across the 2.40s chime
        if (heroDividerRef.current) {
          tl.to(
            heroDividerRef.current,
            {
              opacity: 1,
              scaleY: 1,
              duration: 0.38 * timeScale,
              ease: "power2.out",
            },
            2.38 * timeScale
          );
        }

        // 2.45-3.45s: Act II — "From Gujarat Time Company." arrives cleanly on the right
        applyLetterWaveToTimeline(
          tl,
          companionGlyphs,
          2.45 * timeScale,
          0.62 * timeScale,
          0.42 * timeScale,
          useBlur,
          2.60 * timeScale,
          "0.45em",
          -62
        );

        // 4.35-4.85s: Smooth complete phrase dissolve
        if (phraseRef.current) {
          tl.to(
            phraseRef.current,
            {
              opacity: 0,
              duration: 0.50 * timeScale,
              ease: "power1.inOut",
            },
            4.35 * timeScale
          );
        }

        // 4.70-5.20s: Scrim fades out cleanly
        if (scrimRef.current) {
          tl.to(
            scrimRef.current,
            {
              opacity: 0,
              duration: 0.50 * timeScale,
              ease: "power1.out",
            },
            4.70 * timeScale
          );
        }
      } else {
        // Unified single-wave chapter reveals
        applyLetterWaveToTimeline(
          tl,
          allGlyphs,
          0.40 * timeScale,
          1.20 * timeScale,
          0.80 * timeScale,
          useBlur,
          1.60 * timeScale
        );

        if (phraseRef.current) {
          tl.to(
            phraseRef.current,
            {
              opacity: 0,
              duration: 0.70 * timeScale,
              ease: "power1.inOut",
            },
            4.10 * timeScale
          );
        }

        if (scrimRef.current) {
          tl.to(
            scrimRef.current,
            {
              opacity: 0,
              duration: 0.56 * timeScale,
              ease: "power1.out",
            },
            4.64 * timeScale
          );
        }
      }

      // Evaluate timeline at t=0 BEFORE lifting visibility so glyphs start at opacity 0
      tl.time(0);
      setReadyToShow(true);

      const clock = await startSynchronizedTitleClock({
        audioUrl: config.audioUrl,
        soundEnabled: initialSoundRef.current,
        isAborted: () => abortedRef.current,
      });
      clockRef.current = clock;

      if (abortedRef.current) {
        clock.stopAndFade();
        return;
      }

      const tick = () => {
        if (abortedRef.current || completedRef.current) return;
        const elapsed = clock.getElapsedSeconds();
        tl?.time(Math.min(elapsed, totalDuration));
        if (elapsed >= totalDuration) {
          finishOnce();
          return;
        }
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    };

    void setup();

    return () => {
      abortedRef.current = true;
      cancelAnimationFrame(rafId);
      if (reducedTimer) clearTimeout(reducedTimer);
      tl?.kill();
      clockRef.current?.stopAndFade();
    };
  }, [
    isClient,
    isHeroShift,
    config.id,
    config.audioUrl,
    reducedMotion,
    timeScale,
    totalDuration,
    finishOnce,
  ]);

  if (!isClient) return null;

  const renderTokens = (tokenList: WordToken[]) =>
    tokenList.map((token, tIdx) => {
      if (token.isSpace) {
        return (
          <span key={`sp-${tIdx}`} className="inline-block w-[0.26em]">
            &nbsp;
          </span>
        );
      }
      return (
        <span
          key={`wd-${tIdx}`}
          className={`inline-flex whitespace-nowrap ${
            token.isAccent ? "italic text-[#F4CB82]" : "text-[#FFF5DF]"
          }`}
        >
          {token.graphemes.map((g) => (
            <span
              key={`g-${g.visibleIndex}`}
              data-gtc-glyph={g.visibleIndex}
              className="inline-block will-change-transform"
            >
              {g.char}
            </span>
          ))}
        </span>
      );
    });

  const overlay = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={fullAccessibleTitle}
      data-testid="cinematic-title-overlay"
      data-title-id={config.id}
      data-reveal-mode={revealMode}
      style={{
        paddingTop: "max(1rem, env(safe-area-inset-top))",
        paddingRight: "max(1rem, env(safe-area-inset-right))",
        paddingBottom: "max(1rem, env(safe-area-inset-bottom))",
        paddingLeft: "max(1rem, env(safe-area-inset-left))",
      }}
      className="cinematic-viewport fixed inset-0 z-[60] grid w-full place-items-center overflow-hidden select-none"
    >
      {/* 88% near-black indigo scrim over paused scene */}
      <div
        ref={scrimRef}
        aria-hidden="true"
        style={{ backgroundColor: "rgba(7, 10, 18, 0.88)", opacity: 0 }}
        className="pointer-events-none fixed inset-0"
      />

      {/* Single accessible heading in DOM */}
      <h1 className="sr-only">{fullAccessibleTitle}</h1>

      {/* Edge-only discreet Mute and Skip controls */}
      <div className="fixed right-4 top-4 z-10 flex items-center gap-2 sm:right-8 sm:top-6">
        <button
          type="button"
          onClick={onToggleSound}
          aria-pressed={!soundEnabled}
          aria-label={soundEnabled ? "Mute title audio" : "Audio muted"}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[rgba(255,245,223,0.18)] bg-[rgba(11,14,24,0.55)] px-3 py-1.5 text-xs font-medium text-[#e2ded6] transition-colors hover:border-[rgba(244,203,130,0.65)] hover:text-[#FFF5DF]"
        >
          {soundEnabled ? (
            <>
              <Volume2 className="h-3.5 w-3.5 text-[#F4CB82]" strokeWidth={1.6} aria-hidden="true" />
              <span>Sound</span>
            </>
          ) : (
            <>
              <VolumeX className="h-3.5 w-3.5 text-[#8b8d9c]" strokeWidth={1.6} aria-hidden="true" />
              <span>Muted</span>
            </>
          )}
        </button>

        <button
          type="button"
          autoFocus
          onClick={handleSkip}
          data-testid="skip-cinematic-title"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[rgba(244,203,130,0.34)] bg-[rgba(11,14,24,0.55)] px-3.5 py-1.5 text-xs font-medium text-[#FFF5DF] transition-colors hover:border-[#F4CB82]"
        >
          <span>{reducedMotion ? "Continue" : "Skip story"}</span>
          <FastForward className="h-3.5 w-3.5 text-[#F4CB82]" strokeWidth={1.6} aria-hidden="true" />
        </button>
      </div>

      {/* Off-screen natural-width measurement lines (invisible, zero layout shift) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed left-[-9999px] top-[-9999px] opacity-0"
      >
        <div
          ref={lineMeasureRef}
          style={{
            fontFamily: "var(--font-gtc-display), Georgia, serif",
            fontWeight: 400,
            letterSpacing: "0.01em",
            lineHeight: 1.03,
            whiteSpace: "nowrap",
          }}
        >
          {isHeroShift ? (
            <span className="inline-flex items-center whitespace-nowrap">
              <span className="italic" style={{ fontSize: "1.12em" }}>
                {primaryText}
              </span>
              <span className="mx-[0.42em] inline-block w-[1px] sm:mx-[0.55em]" />
              <span>{isPortrait ? tokens.compLine1Text : accentText}</span>
            </span>
          ) : isPortrait ? (
            tokens.mobileLine1.map((t) => t.text).join("")
          ) : (
            <>
              <span>{primaryText}</span>
              <span> </span>
              <span className="italic">{accentText}</span>
            </>
          )}
        </div>
        {!isHeroShift && isPortrait ? (
          <div
            ref={line2MeasureRef}
            style={{
              fontFamily: "var(--font-gtc-display), Georgia, serif",
              fontWeight: 400,
              letterSpacing: "0.01em",
              lineHeight: 1.03,
              whiteSpace: "nowrap",
            }}
          >
            {tokens.mobileLine2.map((t) => t.text).join("")}
          </div>
        ) : null}
      </div>

      {/* Visual split title centered in viewport */}
      <div
        ref={phraseRef}
        aria-hidden="true"
        style={{
          fontFamily: "var(--font-gtc-display), Georgia, serif",
          fontWeight: 400,
          letterSpacing: "0.01em",
          fontKerning: "normal",
          fontSize: `${fontSizePx}px`,
          lineHeight: 1.05,
          perspective: "1000px",
          visibility: readyToShow ? "visible" : "hidden",
        }}
        className="relative z-10 flex max-w-full flex-col items-center justify-center text-center"
      >
        {isHeroShift ? (
          <div className="flex flex-nowrap items-center justify-center whitespace-nowrap">
            <span
              ref={heroPartRef}
              data-gtc-part="hero"
              className="inline-flex shrink-0 items-baseline whitespace-nowrap text-[1.12em] will-change-transform"
            >
              {renderTokens(tokens.heroTokens)}
            </span>

            <span
              ref={heroDividerRef}
              data-gtc-part="divider"
              aria-hidden="true"
              className="mx-[0.42em] inline-block h-[1.12em] w-[1px] shrink-0 self-center bg-gradient-to-b from-transparent via-[rgba(244,203,130,0.62)] to-transparent sm:mx-[0.55em]"
            />

            <div
              ref={companionPartRef}
              data-gtc-part="companion"
              className={
                isPortrait
                  ? "flex flex-col items-start text-left"
                  : "flex flex-nowrap items-baseline whitespace-nowrap"
              }
            >
              {isPortrait ? (
                <>
                  <div className="flex flex-nowrap items-baseline whitespace-nowrap">
                    {renderTokens(tokens.companionMobileLine1)}
                  </div>
                  {tokens.companionMobileLine2.length > 0 ? (
                    <div className="flex flex-nowrap items-baseline whitespace-nowrap">
                      {renderTokens(tokens.companionMobileLine2)}
                    </div>
                  ) : null}
                </>
              ) : (
                renderTokens(tokens.companionDesktopTokens)
              )}
            </div>
          </div>
        ) : isPortrait ? (
          <>
            <div className="flex flex-nowrap items-baseline justify-center whitespace-nowrap">
              {renderTokens(tokens.mobileLine1)}
            </div>
            <div className="flex flex-nowrap items-baseline justify-center whitespace-nowrap">
              {renderTokens(tokens.mobileLine2)}
            </div>
          </>
        ) : (
          <div className="flex flex-nowrap items-baseline justify-center whitespace-nowrap">
            {renderTokens(tokens.desktopTokens)}
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(overlay, document.body);
}
