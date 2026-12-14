import { useEffect, useRef, type ReactNode } from "react";
import { ProgressIndicator } from "@/components/ProgressIndicator";
import type { SceneId } from "@/types/reservation";

interface QuestionSceneProps {
  scene: SceneId;
  active: boolean;
  opacity: number;
  children: ReactNode;
}

export function QuestionScene({ scene, active, opacity, children }: QuestionSceneProps) {
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    if (active) return;
    window.scrollTo(0, 0);
    if (scene !== "opening") section.current?.focus({ preventScroll: true });
  }, [scene, active]);

  return (
    <section ref={section} data-scene={scene} className="question"
      tabIndex={-1} aria-labelledby="question-title"
      inert={active} style={{ opacity }}>
      <ProgressIndicator scene={scene} />
      {children}
    </section>
  );
}
