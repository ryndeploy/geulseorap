"use client";

// 숫자를 보여 주다가, 누르면 그 자리에서 직접 쳐서 바꿀 수 있는 칸.
// Enter나 다른 곳을 누르면 적용, Esc는 취소.
import { useState } from "react";

type Props = {
  value: number;
  unit: string;
  min: number;
  max: number;
  label: string; // 화면 읽기용 이름(예: "글씨 크기")
  onChange: (n: number) => void;
  disabled?: boolean;
  className?: string;
};

export function NumberChip({ value, unit, min, max, label, onChange, disabled, className }: Props) {
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    if (draft === null) return;
    const n = Number(draft.replace(/[^\d.]/g, ""));
    setDraft(null);
    if (!draft.trim() || !Number.isFinite(n)) return;
    onChange(Math.min(max, Math.max(min, Math.round(n * 10) / 10)));
  };

  if (draft !== null) {
    return (
      <span className={`num-chip editing${className ? ` ${className}` : ""}`}>
        <input
          autoFocus
          inputMode="decimal"
          aria-label={`${label} (${min}~${max}${unit})`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onFocus={(e) => e.target.select()}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            } else if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              setDraft(null);
            }
          }}
        />
        <span>{unit}</span>
      </span>
    );
  }
  return (
    <button
      type="button"
      className={`num-chip${className ? ` ${className}` : ""}`}
      disabled={disabled}
      aria-label={`${label} ${value}${unit}, 눌러서 직접 입력`}
      title="눌러서 숫자를 직접 입력해요"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => setDraft(String(value))}
    >
      {value}
      {unit}
    </button>
  );
}
