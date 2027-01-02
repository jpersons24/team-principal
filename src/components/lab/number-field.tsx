import { useState } from "react";

interface NumberFieldProps {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  label?: string;
  id?: string;
  describedBy?: string;
  className?: string;
}

/** A number that can be half typed without changing what it stands for. */
export function NumberField({
  value,
  min,
  max,
  step,
  onChange,
  label,
  id,
  describedBy,
  className,
}: NumberFieldProps) {
  const [text, setText] = useState<string | null>(null);

  return (
    <input
      type="number"
      inputMode="decimal"
      id={id}
      className={className}
      aria-label={label}
      aria-describedby={describedBy}
      min={min}
      max={max}
      step={step}
      value={text ?? value}
      onChange={(event) => {
        setText(event.target.value);
        const next = event.target.valueAsNumber;
        if (next >= min && next <= max) onChange(next);
      }}
      onBlur={(event) => {
        const next = event.target.valueAsNumber;
        if (Number.isFinite(next) && (next < min || next > max)) {
          onChange(Math.min(max, Math.max(min, next)));
        }
        setText(null);
      }}
    />
  );
}
