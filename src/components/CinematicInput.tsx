"use client";

import { useId } from "react";

interface CinematicInputProps {
  name?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "email" | "tel";
  inputMode?: "text" | "email" | "tel" | "numeric";
  autoComplete?: string;
  placeholder?: string;
  hint?: string;
  error?: string | null;
  maxLength?: number;
  required?: boolean;
  onSubmit?: () => void;
}

export function CinematicInput({
  name,
  label,
  value,
  onChange,
  type = "text",
  inputMode,
  autoComplete,
  placeholder,
  hint,
  error,
  maxLength = 100,
  required = false,
  onSubmit,
}: CinematicInputProps) {
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy =
    [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div className="space-y-2.5">
      <label
        htmlFor={inputId}
        className="block text-sm font-medium text-[#c2beb6]"
      >
        {label}
      </label>

      <input
        name={name}
        id={inputId}
        type={type}
        inputMode={inputMode}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && onSubmit) {
            e.preventDefault();
            onSubmit();
          }
        }}
        placeholder={placeholder}
        maxLength={maxLength}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className="min-h-12 w-full rounded-lg border border-[rgba(244,241,234,0.2)] bg-[rgba(17,21,35,0.78)] px-4 py-3 text-base text-[#f4f1ea] placeholder-[#8b8d9c] backdrop-blur-md transition-colors focus:border-[#c7a67b] focus:outline-none focus-visible:outline-none sm:text-lg"
      />

      {hint ? (
        <p id={hintId} className="text-xs leading-relaxed text-[#c2beb6]">
          {hint}
        </p>
      ) : null}

      <div aria-live="polite" className="empty:hidden">
        {error ? (
          <p id={errorId} className="text-xs font-medium text-[#e5857b]">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
