"use client";

// 집중 모드 아래 띠: 이번에 쓴 글자와 목표, 쓴 시간, 저장 상태, 나가기.
import { useEffect, useState } from "react";

type Props = {
  written: number;
  goal: number;
  setGoal: (n: number) => void;
  startedAt: number;
  saveLabel: string;
  dim: boolean;
  setDim: (v: boolean) => void;
  onExit: () => void;
};

export const GOAL_MIN = 100;
export const GOAL_MAX = 100000;

export function FocusBar({ written, goal, setGoal, startedAt, saveLabel, dim, setDim, onExit }: Props) {
  const [now, setNow] = useState(startedAt);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const t = setInterval(tick, 15_000);
    return () => clearInterval(t);
  }, []);

  const minutes = Math.max(0, Math.floor((now - startedAt) / 60_000));
  const pct = Math.min(100, Math.round((written / goal) * 100));
  const reached = written >= goal;

  return (
    <div className="focus-bar" role="region" aria-label="집중 모드">
      <div className="focus-goal">
        <span className="focus-num">
          이번에 <b>{written.toLocaleString("ko-KR")}</b>자 /{" "}
          {editing ? (
            <input
              className="focus-goal-input"
              type="number"
              min={GOAL_MIN}
              max={GOAL_MAX}
              step={100}
              defaultValue={goal}
              autoFocus
              aria-label="목표 글자 수"
              onBlur={(e) => {
                const n = Math.round(Number(e.target.value));
                if (n >= GOAL_MIN && n <= GOAL_MAX) setGoal(n);
                setEditing(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                if (e.key === "Escape") {
                  e.stopPropagation();
                  setEditing(false);
                }
              }}
            />
          ) : (
            <button className="focus-goal-btn" onClick={() => setEditing(true)} title="눌러서 목표 바꾸기">
              목표 {goal.toLocaleString("ko-KR")}자
            </button>
          )}
        </span>
        <span className={reached ? "focus-track done" : "focus-track"} aria-hidden="true">
          <span style={{ width: `${pct}%` }} />
        </span>
        {reached ? <span className="focus-done">목표 다 채웠어요</span> : null}
      </div>
      <span className="focus-meta">{minutes ? `${minutes}분째` : "방금 시작"} · {saveLabel}</span>
      <label className="focus-dim">
        <input type="checkbox" checked={dim} onChange={(e) => setDim(e.target.checked)} />
        쓰는 문단만 밝게
      </label>
      <button className="small" onClick={onExit} title="Esc">
        나가기
      </button>
    </div>
  );
}
