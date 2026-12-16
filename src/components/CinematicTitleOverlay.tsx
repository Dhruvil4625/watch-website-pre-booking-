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
  /** Primary warm-ivory text segment (e.g. "Discover Your") */
  primaryText: string;
  /** Italic champagne-gold accent segment (e.g. "Time") */
  accentText: string;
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
  onComplete: () => void;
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

function buildSegmentedLines(primaryRaw: string, accentRaw: string) {
  let visibleCounter = 0;

  const tokenize = (raw: string, isAccent: boolean): WordToken[] => {
    const parts = raw.split(/(\s+)/);
    return parts
      .filter((p) => p.length > 0)
      .map((part) => {
        if (/^\s+$/.test(part)) {
          return { text: part, isAccent, isSpace: true, graphemes: [] };
        }
        const chars = segmentGraphemes(part).map((char) => ({
          char,
          visibleIndex: visibleCounter++,
        }));
        return { text: part, isAccent, isSpace: false, graphemes: chars };
      });
  };

  // Portrait mobile splits cleanly before accentText (or cleanly on the 2-part phrase)
  // For "Discover Your" + "Time", portrait puts "Discover" above "Your Time" as directed.
  const desktopTokens = [
    ...tokenize(primaryRaw, false),
    ...(primaryRaw && accentRaw ? [{ text: " ", isAccent: false, isSpace: true, graphemes: [] }] : []),
    ...tokenize(accentRaw, true),
  ];

  // Build portrait two-line layout preserving exact visible indices
  const primaryWords = primaryRaw.trim().split(/\s+/).filter(Boolean);
  const portraitFirstWord = primaryWords.length > 1 && primaryRaw === "Discover Your" ? "Discover" : primaryRaw;
  const portraitSecondPrefix =
    primaryWords.length > 1 && primaryRaw === "Discover Your" ? "Your " : "";

  let mobileCounter = 0;
  const tokenizeMobile = (raw: string, isAccent: boolean): WordToken[] =>
    raw
      .split(/(\s+)/)
      .filter((p) => p.length > 0)
      .map((part) => {
        if (/^\s+$/.test(part)) {
          return { text: part, isAccent, isSpace: true, graphemes: [] };
        }
        const chars = segmentGraphemes(part).map((char) => ({
          char,
          visibleIndex: mobileCounter++,
        }));
        return { text: part, isAccent, isSpace: false, graphemes: chars };
      });

  const mobileLine1 = tokenizeMobile(portraitFirstWord, false);
  const mobileLine2 = [
    ...tokenizeMobile(portraitSecondPrefix, false),
    ...tokenizeMobile(accentRaw, true),
  ];

  return {
    desktopTokens,
    mobileLine1,
    mobileLine2,
    totalVisible: visibleCounter,
  };
}

function isLowPowerDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const cores = navigator.hardwareConcurrency ?? 8;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } })
    .connection;
  return cores <= 4 || Boolean(conn?.saveData);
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

  const safeName = (visitorName || "Guest").trim();
  const primaryText = config.primaryText.replace("{name}", safeName);
  const accentText = config.accentText.replace("{name}", safeName);
  const fullAccessibleTitle = `${primaryText} ${accentText}`.trim();

  const totalDuration = config.durationSeconds ?? 5.2;
  const timeScale = totalDuration / 5.2;

  const { desktopTokens, mobileLine1, mobileLine2 } = useMemo(
    () => buildSegmentedLines(primaryText, accentText),
    [primaryText, accentText]
  );

  const [isPortrait, setIsPortrait] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 640 : false
  );
  const [fontSizePx, setFontSizePx] = useState<number>(64);
  const [readyToShow, setReadyToShow] = useState(false);

  const scrimRef = useRef<HTMLDivElement>(null);
  const phraseRef = useRef<HTMLDivElement>(null);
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

  const finishOnce = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    abortedRef.current = true;
    clockRef.current?.stopAndFade();
    onCompleteRef.current();
  }, []);

  const handleSkip = useCallback(() => {
    finishOnce();
  }, [finishOnce]);

  // Sync mute state cleanly to active audio clock without restarting visuals
  useEffect(() => {
    clockRef.current?.setMuted(!soundEnabled);
  }, [soundEnabled]);

  // Escape key & focus cleanup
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

  // Measure typography once fonts are ready and run synchronized 5.2s GSAP sequence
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

      // Wait briefly for Cormorant Garamond before measuring widths
      if (document.fonts?.ready) {
        await Promise.race([
          document.fonts.ready,
          new Promise<void>((res) => setTimeout(res, 500)),
        ]);
      }
      if (abortedRef.current) return;

      // Compute clean non-wrapping font size before starting animation so nothing jumps
      let computedSize = portrait ? vw * 0.135 : vw * 0.104;
      const maxTargetW = portrait ? vw * 0.88 : vw * 0.80;

      const measureEl = lineMeasureRef.current;
      const measureEl2 = line2MeasureRef.current;
      if (measureEl) {
        measureEl.style.fontSize = `${computedSize}px`;
        if (measureEl2) measureEl2.style.fontSize = `${computedSize}px`;

        const w1 = measureEl.getBoundingClientRect().width;
        const w2 = portrait && measureEl2 ? measureEl2.getBoundingClientRect().width : 0;
        const maxW = Math.max(w1, w2);
        if (maxW > maxTargetW && maxW > 0) {
          computedSize = Math.floor(computedSize * (maxTargetW / maxW));
        }
        // Keep vertical budget safe on short landscape viewports
        const maxHeightPx = portrait ? vh * 0.32 : vh * 0.45;
        if (computedSize * (portrait ? 2.15 : 1.2) > maxHeightPx) {
          computedSize = Math.floor(maxHeightPx / (portrait ? 2.15 : 1.2));
        }
      }

      setFontSizePx(Math.max(24, Math.round(computedSize)));
      await new Promise<void>((res) => requestAnimationFrame(() => res()));
      if (abortedRef.current) return;

      setReadyToShow(true);

      // Reduced motion: display settled full title immediately without wave/blur, allow prompt advance
      const glyphs = Array.from(
        phraseRef.current?.querySelectorAll<HTMLSpanElement>("[data-gtc-glyph]") ?? []
      );

      if (reducedMotion) {
        if (scrimRef.current) gsap.set(scrimRef.current, { opacity: 1 });
        if (phraseRef.current) gsap.set(phraseRef.current, { opacity: 1 });
        for (const el of glyphs) {
          gsap.set(el, {
            opacity: 1,
            y: 0,
            rotationY: 0,
            scale: 1,
            filter: "none",
            textShadow: "none",
          });
        }
        reducedTimer = setTimeout(() => {
          finishOnce();
        }, 1600);
        return;
      }

      const useBlur = !isLowPowerDevice();
      const tScrimInEnd = 0.40 * timeScale;
      const tWaveStart = 0.40 * timeScale;
      const tWaveSpan = 1.20 * timeScale;
      const tLetterDur = 0.80 * timeScale;
      const tLetterOpacityDur = tLetterDur * 0.75; // Full opacity by 75% of letter motion
      const tDissolveStart = 4.10 * timeScale;
      const tDissolveDur = 0.70 * timeScale;
      const tScrimOutStart = 4.64 * timeScale;
      const tScrimOutDur = 0.56 * timeScale;

      tl = gsap.timeline({ paused: true });

      if (scrimRef.current) {
        tl.fromTo(
          scrimRef.current,
          { opacity: 0 },
          { opacity: 1, duration: tScrimInEnd, ease: "power1.out" },
          0
        );
      }

      const N = glyphs.length;

      glyphs.forEach((el, idx) => {
        const startSec =
          N > 1 ? tWaveStart + (tWaveSpan * idx) / (N - 1) : 1.60 * timeScale;

        gsap.set(el, {
          opacity: 0,
          y: "0.51em",
          rotationY: -67,
          scale: 0.80,
          filter: useBlur ? "blur(4px)" : "none",
          textShadow: "0 0 18px rgba(244, 203, 130, 0.46)",
          transformPerspective: 1000,
          transformOrigin: "50% 62%",
        });

        // Rise, turn, focus, and clear leading highlight
        tl!.to(
          el,
          {
            y: 0,
            rotationY: 0,
            scale: 1,
            filter: "blur(0px)",
            textShadow: "0 0 0px rgba(244, 203, 130, 0)",
            duration: tLetterDur,
            ease: "power1.out",
          },
          startSec
        );
        tl!.set(el, { filter: "none" }, startSec + tLetterDur);

        tl!.to(
          el,
          {
            opacity: 1,
            duration: tLetterOpacityDur,
            ease: "power1.out",
          },
          startSec
        );
      });

      if (phraseRef.current) {
        tl.to(
          phraseRef.current,
          {
            opacity: 0,
            duration: tDissolveDur,
            ease: "power1.inOut",
          },
          tDissolveStart
        );
      }

      if (scrimRef.current) {
        tl.to(
          scrimRef.current,
          {
            opacity: 0,
            duration: tScrimOutDur,
            ease: "power1.out",
          },
          tScrimOutStart
        );
      }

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
    config.id,
    config.audioUrl,
    reducedMotion,
    timeScale,
    totalDuration,
    finishOnce,
  ]);

  if (!isClient) return null;

  const renderTokens = (tokens: WordToken[]) =>
    tokens.map((token, tIdx) => {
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
          onClick={handleSkip}
          data-testid="skip-cinematic-title"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[rgba(244,203,130,0.34)] bg-[rgba(11,14,24,0.55)] px-3.5 py-1.5 text-xs font-medium text-[#FFF5DF] transition-colors hover:border-[#F4CB82]"
        >
          <span>{reducedMotion ? "Continue" : "Skip"}</span>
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
          {isPortrait ? (
            mobileLine1.map((t) => t.text).join("")
          ) : (
            <>
              <span>{primaryText}</span>
              <span> </span>
              <span className="italic">{accentText}</span>
            </>
          )}
        </div>
        {isPortrait ? (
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
            {mobileLine2.map((t) => t.text).join("")}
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
          lineHeight: 1.03,
          perspective: "1000px",
          visibility: readyToShow ? "visible" : "hidden",
        }}
        className="relative z-10 flex max-w-full flex-col items-center justify-center text-center"
      >
        {isPortrait ? (
          <>
            <div className="flex flex-nowrap items-baseline justify-center whitespace-nowrap">
              {renderTokens(mobileLine1)}
            </div>
            <div className="flex flex-nowrap items-baseline justify-center whitespace-nowrap">
              {renderTokens(mobileLine2)}
            </div>
          </>
        ) : (
          <div className="flex flex-nowrap items-baseline justify-center whitespace-nowrap">
            {renderTokens(desktopTokens)}
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(overlay, document.body);
}
