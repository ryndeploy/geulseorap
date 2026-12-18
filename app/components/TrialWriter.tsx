"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { KIND_LABEL, newId, saveItem, type Item, type Kind } from "@/lib/storage";
import { timeLabel } from "./useDrawer";

const AUTOSAVE_MS = 1500;

function blank(): Item {
  const now = Date.now();
  return { id: newId(), kind: "memo", title: "", body: "", createdAt: now, updatedAt: now };
}

// 저장이 잘 되는지 써 볼 수 있는 임시 글 상자예요.
// 진짜 에디터를 만들면 이 자리를 바꿀 거예요.
export function TrialWriter({
  editing,
  onSaved,
}: {
  editing: Item | null;
  onSaved: () => void;
}) {
  const [item, setItem] = useState<Item>(blank);
  const [status, setStatus] = useState<"empty" | "dirty" | "saving" | "saved" | "error">("empty");
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(item);
  useEffect(() => {
    latest.current = item;
  }, [item]);

  useEffect(() => {
    if (!editing) return;
    // 목록에서 고른 글을 글 상자에 불러와요.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setItem(editing);
    setSavedAt(editing.updatedAt);
    setStatus("saved");
  }, [editing]);

  const save = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    const current = latest.current;
    if (!current.title.trim() && !current.body.trim()) return;
    setStatus("saving");
    try {
      const saved = await saveItem(current);
      setSavedAt(saved.updatedAt);
      setStatus("saved");
      onSaved();
    } catch {
      setStatus("error");
    }
  }, [onSaved]);

  const change = (patch: Partial<Item>) => {
    setItem((prev) => ({ ...prev, ...patch }));
    setStatus("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(save, AUTOSAVE_MS);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save]);

  const startNew = async () => {
    await save();
    setItem(blank());
    setSavedAt(null);
    setStatus("empty");
  };

  const statusText =
    status === "saving"
      ? "이 브라우저에 저장하는 중…"
      : status === "saved" && savedAt
        ? `이 브라우저에 저장됨 · ${timeLabel(savedAt)}`
        : status === "dirty"
          ? "저장 안 된 내용이 있어요"
          : status === "error"
            ? "저장하지 못했어요. 다시 눌러 주세요"
            : "쓰기 시작하면 이 브라우저에 자동으로 저장돼요";

  return (
    <section className="card">
      <div className="card-head">
        <h2>저장 시험해 보기</h2>
        <span className={`save-status ${status}`} aria-live="polite">
          {statusText}
        </span>
      </div>
      <p className="hint">진짜 에디터가 들어갈 자리예요. 지금은 저장이 잘 되는지 써 보는 용도예요.</p>
      <div className="row">
        <select
          value={item.kind}
          onChange={(e) => change({ kind: e.target.value as Kind })}
          aria-label="글 종류"
        >
          {(Object.keys(KIND_LABEL) as Kind[]).map((k) => (
            <option key={k} value={k}>
              {KIND_LABEL[k]}
            </option>
          ))}
        </select>
        <input
          className="title-input"
          placeholder="제목"
          value={item.title}
          onChange={(e) => change({ title: e.target.value })}
        />
      </div>
      <textarea
        placeholder="여기에 써 보세요"
        value={item.body}
        onChange={(e) => change({ body: e.target.value })}
        rows={8}
      />
      <div className="row end">
        <button onClick={startNew}>새 글</button>
        <button className="primary" onClick={save}>
          저장 (Ctrl+S)
        </button>
      </div>
    </section>
  );
}
