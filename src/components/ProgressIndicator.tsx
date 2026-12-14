import { GTC_CONFIG } from "@/config/gtc";
import type { SceneId } from "@/types/reservation";

const steps = GTC_CONFIG.sceneOrder.filter(step => step !== "opening" && step !== "success");

export function ProgressIndicator({ scene }: { scene: SceneId }) {
  const current = steps.findIndex(step => step === scene) + 1;
  if (!current) return null;
  return (
    <div className="progress" role="progressbar" aria-label="Reservation progress"
      aria-valuenow={current} aria-valuemin={0} aria-valuemax={steps.length}>
      <span>Step {current} of {steps.length}</span>
      <div className="segments">
        {steps.map((step, index) => <i key={step} data-active={index < current} />)}
      </div>
    </div>
  );
}
