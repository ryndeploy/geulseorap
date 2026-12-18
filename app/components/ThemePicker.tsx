"use client";

import { useEffect, useState } from "react";
import { applyTheme, readThemePref, type ThemePref } from "./theme";

const OPTIONS: { value: ThemePref; label: string }[] = [
  { value: "light", label: "밝게" },
  { value: "dark", label: "어둡게" },
  { value: "system", label: "기기 따라" },
];

export function ThemePicker({ className = "" }: { className?: string }) {
  const [pref, setPref] = useState<ThemePref>("system");

  useEffect(() => {
    // 저장해 둔 테마를 읽어 와요.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPref(readThemePref());
  }, []);

  useEffect(() => {
    if (pref !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [pref]);

  const choose = (value: ThemePref) => {
    setPref(value);
    applyTheme(value);
  };

  return (
    <div className={`theme-picker ${className}`} role="radiogroup" aria-label="테마">
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={pref === o.value}
          className={pref === o.value ? "on" : ""}
          onClick={() => choose(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
