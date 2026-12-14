"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import { GTC_CONFIG } from "@/config/gtc";

export function GujaratStage({ yaw }: { yaw: number }) {
  const mount = useRef<HTMLDivElement>(null);
  const direction = useRef(yaw);
  const renderView = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    direction.current = yaw;
    renderView.current?.();
  }, [yaw]);

  useEffect(() => {
    const container = mount.current;
    if (!container) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ powerPreference: "low-power" });
    } catch {
      return; // The same panorama is already visible as a static backdrop.
    }

    const canvas = renderer.domElement;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(68, 1, 0.1, 100);
    let disposed = false;

    function draw() {
      const yawRad = THREE.MathUtils.degToRad(direction.current);
      camera.lookAt(Math.cos(yawRad), -0.035, Math.sin(yawRad));
      renderer.render(scene, camera);
    }

    const resize = () => {
      const width = container.clientWidth;
      const height = Math.max(1, container.clientHeight);
      camera.aspect = width / height;
      camera.fov = camera.aspect < 1 ? 88 : 78;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      renderer.setSize(width, height, false);
      draw();
    };

    function fallback() {
      renderView.current = null;
      observer.disconnect();
      canvas.remove();
    }

    const observer = new ResizeObserver(resize);
    canvas.addEventListener("webglcontextlost", fallback);
    const texture = new THREE.TextureLoader().load(GTC_CONFIG.panorama.url, (image) => {
      if (disposed || renderer.getContext().isContextLost()) return;
      image.mapping = THREE.EquirectangularReflectionMapping;
      image.colorSpace = THREE.SRGBColorSpace;
      scene.background = image;
      renderView.current = draw;
      resize();
      container.appendChild(canvas);
      observer.observe(container);
    });

    return () => {
      disposed = true;
      canvas.removeEventListener("webglcontextlost", fallback);
      fallback();
      texture.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={mount}
      aria-hidden="true"
      className="panorama"
      style={{ backgroundImage: `url("${GTC_CONFIG.panorama.url}")` }}
    />
  );
}
