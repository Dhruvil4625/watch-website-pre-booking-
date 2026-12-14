"use client";

import { useId } from "react";

interface CinematicInputProps {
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
    <div className="field">
      <label
        htmlFor={inputId}
        className="sr-only"
      >
        {label}
      </label>

      <input
        id={inputId}
        type={type}
        inputMode={inputMode}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing && onSubmit) {
            e.preventDefault();
            onSubmit();
          }
        }}
        placeholder={placeholder}
        maxLength={maxLength}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        enterKeyHint="next"
      />

      {hint ? (
        <p id={hintId} className="text-xs leading-relaxed text-[#8b8d9c]">
          {hint}
        </p>
      ) : null}

      <div aria-live="polite" className="error">
        {error ? (
          <p id={errorId}>
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
