import { AudioLines, Pause } from "lucide-react";

interface ReducedMotionToggleProps {
  reducedMotion: boolean;
  onToggle: () => void;
}

export function ReducedMotionToggle({ reducedMotion, onToggle }: ReducedMotionToggleProps) {
  const Icon = reducedMotion ? Pause : AudioLines;
  return (
    <button
      type="button"
      onClick={onToggle}
      className="motion-toggle"
      aria-pressed={reducedMotion}
      title={reducedMotion ? "Enable full motion" : "Reduce motion"}
    >
      <Icon size={19} strokeWidth={1.6} aria-hidden="true" />
      {reducedMotion ? "Reduced motion" : "Full motion"}
    </button>
  );
}
