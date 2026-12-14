import { ArrowRight } from "lucide-react";

interface ContinueButtonProps {
  label: string;
  onClick: () => void;
}

export function ContinueButton({ label, onClick }: ContinueButtonProps) {
  return (
    <button type="button" className="continue" onClick={onClick}>
      {label}
      <ArrowRight size={20} strokeWidth={1.5} aria-hidden="true" />
    </button>
  );
}
