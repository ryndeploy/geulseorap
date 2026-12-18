"use client";

// 설정은 이 브라우저의 localStorage에 저장해요. (글이 아니라서 백업 파일에는 안 들어가요.)
import { createContext, useCallback, useContext, useEffect, useState } from "react";

export type AutosaveMode = "pause" | "30" | "60" | "300" | "off";

export type Settings = {
  fontSize: number; // 12~20
  zoom: number; // 쓰기 화면 확대 80~150(%)
  autosave: AutosaveMode;
  countSpaces: boolean; // 글자 수에 띄어쓰기 넣기
  trashAutoEmpty: boolean; // 30일 지난 휴지통 글 저절로 지우기
};

export const DEFAULT_SETTINGS: Settings = {
  fontSize: 16,
  zoom: 100,
  autosave: "pause",
  countSpaces: true,
  trashAutoEmpty: true,
};

export const AUTOSAVE_LABEL: Record<AutosaveMode, string> = {
  pause: "쓰다가 멈추면 바로",
  "30": "30초마다",
  "60": "1분마다",
  "300": "5분마다",
  off: "끄기 (저장 버튼이나 Ctrl+S로 저장)",
};

const KEY = "geulseorap-settings";

export function readSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>;
    const s = { ...DEFAULT_SETTINGS, ...raw };
    s.fontSize = Math.min(20, Math.max(12, Math.round(Number(s.fontSize) || 16)));
    s.zoom = Math.min(150, Math.max(80, Math.round((Number(s.zoom) || 100) / 10) * 10));
    if (!(s.autosave in AUTOSAVE_LABEL)) s.autosave = "pause";
    return s;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

type Ctx = { settings: Settings; update: (patch: Partial<Settings>) => void };
const SettingsCtx = createContext<Ctx | null>(null);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);

  useEffect(() => {
    // 저장해 둔 설정을 읽어 와요.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSettings(readSettings());
  }, []);

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // 저장이 막힌 브라우저면 이번 방문 동안만 써요.
      }
      return next;
    });
  }, []);

  return <SettingsCtx.Provider value={{ settings, update }}>{children}</SettingsCtx.Provider>;
}

export function useSettings() {
  const v = useContext(SettingsCtx);
  if (!v) throw new Error("SettingsProvider 안에서만 쓸 수 있어요.");
  return v;
}

export function countChars(text: string, countSpaces: boolean) {
  return countSpaces ? text.length : text.replace(/\s/g, "").length;
}
