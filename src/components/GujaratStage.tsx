"use client";

import gsap from "gsap";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { StaticGujaratBackdrop } from "@/components/StaticGujaratBackdrop";
import { GTC_CONFIG } from "@/config/gtc";
import { PANORAMA_VIEWS, type StagePhase } from "@/config/scenes";
import { useWebGLAvailable } from "@/lib/client-stores";

export interface GujaratStageProps {
  phase: StagePhase;
  pointerX: number;
  pointerY: number;
  dragYawOffset: number;
  dragPitchOffset: number;
  isInputFocused: boolean;
  reducedMotion: boolean;
  /** Incrementing token to trigger a restrained foreground highlight sweep (e.g. Name -> 18+). */
  sweepTrigger: number;
  forceStaticFallback?: boolean;
}

interface CameraProxy {
  yawDeg: number;
  pitchDeg: number;
  fov: number;
}

function getShortestAngleDelta(fromDeg: number, toDeg: number): number {
  return ((((toDeg - fromDeg) % 360) + 540) % 360) - 180;
}

function getResponsiveFov(baseFov: number, aspect: number): number {
  if (aspect < 0.85) {
    return Math.min(72, baseFov + 8);
  }
  return baseFov;
}

export function GujaratStage({
  phase,
  pointerX,
  pointerY,
  dragYawOffset,
  dragPitchOffset,
  isInputFocused,
  reducedMotion,
  sweepTrigger,
  forceStaticFallback = false,
}: GujaratStageProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const stageRootRef = useRef<HTMLDivElement>(null);
  const webglAvailable = useWebGLAvailable();
  const [contextFailed, setContextFailed] = useState(false);
  const [textureFailed, setTextureFailed] = useState(false);
  const [textureLoaded, setTextureLoaded] = useState(false);
  const [sweepActive, setSweepActive] = useState(false);

  const pointerRef = useRef({ x: pointerX, y: pointerY });
  const dragOffsetRef = useRef({ yaw: dragYawOffset, pitch: dragPitchOffset });
  const isInputFocusedRef = useRef(isInputFocused);
  const reducedMotionRef = useRef(reducedMotion);
  const phaseRef = useRef(phase);
  const isTransitioningRef = useRef(false);

  useEffect(() => {
    pointerRef.current = { x: pointerX, y: pointerY };
    dragOffsetRef.current = { yaw: dragYawOffset, pitch: dragPitchOffset };
    isInputFocusedRef.current = isInputFocused;
    reducedMotionRef.current = reducedMotion;
    phaseRef.current = phase;
  }, [pointerX, pointerY, dragYawOffset, dragPitchOffset, isInputFocused, reducedMotion, phase]);

  const activeTweenRef = useRef<gsap.core.Tween | null>(null);
  const threeRefs = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    texture: THREE.Texture | null;
    proxy: CameraProxy;
    smoothedPointerX: number;
    smoothedPointerY: number;
    smoothedDragYaw: number;
    smoothedDragPitch: number;
    aspect: number;
  } | null>(null);

  const useWebGL =
    webglAvailable && !forceStaticFallback && !contextFailed && !textureFailed;

  // Initialize Three.js WebGL renderer & equirectangular panorama texture once.
  useEffect(() => {
    if (!useWebGL || !mountRef.current) return;

    const mountNode = mountRef.current;
    const width = mountNode.clientWidth || window.innerWidth;
    const height = mountNode.clientHeight || window.innerHeight;
    const aspect = width / Math.max(1, height);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: "high-performance",
        alpha: false,
      });
    } catch {
      queueMicrotask(() => setContextFailed(true));
      return;
    }

    const isNarrowMobile = width < 768;
    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, isNarrowMobile ? 1.5 : 2)
    );
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    mountNode.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextFailed(true);
    };
    renderer.domElement.addEventListener("webglcontextlost", handleContextLost);

    const initialView = PANORAMA_VIEWS[phaseRef.current];
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0e18);

    // Camera stays fixed at (0, 0, 0) inside the equirectangular panorama; only yaw, pitch & FOV change.
    const camera = new THREE.PerspectiveCamera(
      getResponsiveFov(initialView.fov, aspect),
      aspect,
      0.1,
      100
    );
    camera.position.set(0, 0, 0);

    const proxy: CameraProxy = {
      yawDeg: initialView.yawDeg,
      pitchDeg: initialView.pitchDeg,
      fov: initialView.fov,
    };

    const state = {
      scene,
      camera,
      renderer,
      texture: null as THREE.Texture | null,
      proxy,
      smoothedPointerX: 0,
      smoothedPointerY: 0,
      smoothedDragYaw: 0,
      smoothedDragPitch: 0,
      aspect,
    };
    threeRefs.current = state;

    let disposed = false;
    const loader = new THREE.TextureLoader();
    loader.load(
      GTC_CONFIG.panorama.url,
      (loadedTexture) => {
        if (disposed) {
          loadedTexture.dispose();
          return;
        }
        loadedTexture.mapping = THREE.EquirectangularReflectionMapping;
        loadedTexture.colorSpace = THREE.SRGBColorSpace;
        loadedTexture.minFilter = THREE.LinearFilter;
        loadedTexture.magFilter = THREE.LinearFilter;
        loadedTexture.needsUpdate = true;

        scene.background = loadedTexture;
        state.texture = loadedTexture;
        setTextureLoaded(true);
        renderer.render(scene, camera);
      },
      undefined,
      () => {
        if (!disposed) {
          setTextureFailed(true);
        }
      }
    );

    const handleResize = () => {
      if (!mountNode || !threeRefs.current) return;
      const w = mountNode.clientWidth || window.innerWidth;
      const h = mountNode.clientHeight || window.innerHeight;
      const nextAspect = w / Math.max(1, h);
      threeRefs.current.aspect = nextAspect;
      threeRefs.current.camera.aspect = nextAspect;
      threeRefs.current.camera.fov = getResponsiveFov(
        threeRefs.current.proxy.fov,
        nextAspect
      );
      threeRefs.current.camera.updateProjectionMatrix();
      threeRefs.current.renderer.setPixelRatio(
        Math.min(window.devicePixelRatio || 1, w < 768 ? 1.5 : 2)
      );
      threeRefs.current.renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    let rafId = 0;
    const renderFrame = (now: number) => {
      if (disposed) return;
      const refs = threeRefs.current;
      if (!refs) return;

      const currentView = PANORAMA_VIEWS[phaseRef.current];
      const suspendManualLook =
        reducedMotionRef.current ||
        currentView.steadyForInput ||
        isInputFocusedRef.current ||
        isTransitioningRef.current;

      const targetPx = suspendManualLook ? 0 : pointerRef.current.x;
      const targetPy = suspendManualLook ? 0 : pointerRef.current.y;
      const targetDragYaw = suspendManualLook ? 0 : dragOffsetRef.current.yaw;
      const targetDragPitch = suspendManualLook ? 0 : dragOffsetRef.current.pitch;

      const damping = reducedMotionRef.current ? 1 : 0.09;
      refs.smoothedPointerX += (targetPx - refs.smoothedPointerX) * damping;
      refs.smoothedPointerY += (targetPy - refs.smoothedPointerY) * damping;
      refs.smoothedDragYaw += (targetDragYaw - refs.smoothedDragYaw) * damping;
      refs.smoothedDragPitch += (targetDragPitch - refs.smoothedDragPitch) * damping;

      // Gentle ambient horizon breathing on calm viewing stages in Full motion
      const ambientDriftYaw = suspendManualLook ? 0 : Math.sin(now * 0.0004) * 1.4;

      const effectiveYaw =
        refs.proxy.yawDeg +
        ambientDriftYaw +
        refs.smoothedPointerX * 3.2 +
        refs.smoothedDragYaw;
      const effectivePitch = Math.max(
        -28,
        Math.min(
          28,
          refs.proxy.pitchDeg - refs.smoothedPointerY * 1.8 + refs.smoothedDragPitch
        )
      );

      if (stageRootRef.current) {
        stageRootRef.current.setAttribute(
          "data-rendered-yaw",
          effectiveYaw.toFixed(2)
        );
      }

      const yawRad = THREE.MathUtils.degToRad(effectiveYaw);
      const pitchRad = THREE.MathUtils.degToRad(effectivePitch);
      const cosPitch = Math.cos(pitchRad);

      refs.camera.lookAt(
        Math.cos(yawRad) * cosPitch,
        Math.sin(pitchRad),
        Math.sin(yawRad) * cosPitch
      );
      refs.renderer.render(refs.scene, refs.camera);

      if (!document.hidden) {
        rafId = window.requestAnimationFrame(renderFrame);
      } else {
        rafId = 0;
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId && !disposed) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    if (!document.hidden) {
      rafId = window.requestAnimationFrame(renderFrame);
    }

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      renderer.domElement.removeEventListener("webglcontextlost", handleContextLost);
      activeTweenRef.current?.kill();

      state.texture?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mountNode) {
        mountNode.removeChild(renderer.domElement);
      }
      threeRefs.current = null;
    };
  }, [useWebGL]);

  // Single GSAP camera controller keyed by the active form step (shortest-arc yaw wrapping).
  useEffect(() => {
    const refs = threeRefs.current;
    if (!refs) return;

    const targetView = PANORAMA_VIEWS[phase];
    const duration = reducedMotion ? 0 : targetView.transitionDuration;

    activeTweenRef.current?.kill();

    const deltaYaw = getShortestAngleDelta(refs.proxy.yawDeg, targetView.yawDeg);
    const nextYaw = refs.proxy.yawDeg + deltaYaw;

    if (duration === 0) {
      refs.proxy.yawDeg = targetView.yawDeg;
      refs.proxy.pitchDeg = targetView.pitchDeg;
      refs.proxy.fov = targetView.fov;
      refs.camera.fov = getResponsiveFov(targetView.fov, refs.aspect);
      refs.camera.updateProjectionMatrix();
      isTransitioningRef.current = false;
      return;
    }

    isTransitioningRef.current = true;
    activeTweenRef.current = gsap.to(refs.proxy, {
      yawDeg: nextYaw,
      pitchDeg: targetView.pitchDeg,
      fov: targetView.fov,
      duration,
      ease: "power3.inOut",
      onUpdate: () => {
        refs.camera.fov = getResponsiveFov(refs.proxy.fov, refs.aspect);
        refs.camera.updateProjectionMatrix();
      },
      onComplete: () => {
        // Normalize stored yaw into [-180, 180] after turn finishes cleanly.
        refs.proxy.yawDeg = ((((refs.proxy.yawDeg % 360) + 540) % 360) - 180);
        isTransitioningRef.current = false;
      },
      onInterrupt: () => {
        isTransitioningRef.current = false;
      },
    });
  }, [phase, reducedMotion]);

  // Restrained foreground gold light sweep when triggered on valid Name -> Welcome transition.
  useEffect(() => {
    if (sweepTrigger === 0 || reducedMotion) return;
    const startTimer = setTimeout(() => setSweepActive(true), 10);
    const endTimer = setTimeout(() => setSweepActive(false), 950);
    return () => {
      clearTimeout(startTimer);
      clearTimeout(endTimer);
    };
  }, [sweepTrigger, reducedMotion]);

  if (!useWebGL) {
    return (
      <StaticGujaratBackdrop
        phase={phase}
        fallbackReason={textureFailed ? "texture-error" : "webgl-unavailable"}
        expectedPath={GTC_CONFIG.panorama.url}
      />
    );
  }

  const currentView = PANORAMA_VIEWS[phase];

  return (
    <div
      ref={stageRootRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 overflow-hidden bg-[#0b0e18]"
      data-testid="gujarat-webgl-stage"
      data-panorama-loaded={textureLoaded ? "true" : "false"}
      data-yaw={currentView.yawDeg}
      data-pitch={currentView.pitchDeg}
    >
      <div
        ref={mountRef}
        className={`h-full w-full transition-opacity duration-500 ${
          textureLoaded ? "opacity-100" : "opacity-0"
        }`}
      />

      {/* Soft local readability gradient behind the question without darkening the entire scene */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{
          background: `radial-gradient(ellipse 62% 52% at 46% 52%, rgba(11,14,24,${currentView.scrimStrength}) 0%, rgba(11,14,24,${Math.max(0.06, currentView.scrimStrength * 0.28)}) 65%, rgba(11,14,24,0.08) 100%)`,
        }}
      />

      {/* Restrained foreground edge highlight sweep on Name -> Welcome */}
      {!reducedMotion && sweepActive ? (
        <div
          className="pointer-events-none absolute inset-0 transition-opacity duration-700"
          style={{
            background:
              "linear-gradient(115deg, rgba(199,166,123,0) 20%, rgba(199,166,123,0.14) 50%, rgba(199,166,123,0) 80%)",
          }}
        />
      ) : null}

      {/* Restrained final sunset horizon glint on confirmed reservation */}
      {phase === "success" ? (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3"
          style={{
            background:
              "linear-gradient(180deg, rgba(199,166,123,0) 0%, rgba(199,166,123,0.08) 100%)",
          }}
        />
      ) : null}
    </div>
  );
}
