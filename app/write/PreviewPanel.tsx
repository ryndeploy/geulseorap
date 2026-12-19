"use client";

// 미리보기: 쓴 글을 읽는 사람 눈으로 봐요. 컴퓨터/휴대폰 폭, 글자 크기 3단, 올리기용 복사.
import { useEffect, useState } from "react";
import { charsLabel } from "../components/format";
import { blockText, isKind, normalize } from "./blocks";

type View = "desk" | "phone";
type Size = "s" | "m" | "l";

const SIZES: { id: Size; label: string }[] = [
  { id: "s", label: "작게" },
  { id: "m", label: "보통" },
  { id: "l", label: "크게" },
];

type Props = {
  title: string;
  html: string; // 에디터에서 꾸밈째 가져온 글
  chars: number;
  onClose: () => void;
  say: (message: string) => void;
};

// 문단마다 한 줄로, 장면 나누기는 "* * *"로 바꾼 꾸밈 없는 글.
export function postingText(html: string) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = doc.body.firstElementChild;
  if (!root) return "";
  const lines: string[] = [];
  for (const el of Array.from(root.children)) {
    const tag = el.tagName.toLowerCase();
    const kind = el.getAttribute("data-sb");
    if (isKind(kind)) lines.push("", blockText(kind, normalize(el.getAttribute("data-sb-data") ?? "")), "");
    else if (tag === "hr") lines.push("", "* * *", "");
    else if (tag === "ul" || tag === "ol") {
      for (const li of Array.from(el.children)) lines.push(`- ${(li.textContent ?? "").trim()}`);
    } else if (tag === "blockquote") {
      for (const p of Array.from(el.children)) lines.push(p.textContent ?? "");
    } else lines.push(el.textContent ?? "");
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function PreviewPanel({ title, html, chars, onClose, say }: Props) {
  const [view, setView] = useState<View>("desk");
  const [size, setSize] = useState<Size>("m");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const minutes = Math.max(1, Math.round(chars / 500));

  const copyPlain = async () => {
    try {
      await navigator.clipboard.writeText(postingText(html));
      say("글만 복사했어요. 올릴 곳에 붙여 넣으면 돼요.");
    } catch {
      say("복사하지 못했어요. 브라우저가 막았을 수 있어요.");
    }
  };

  const copyStyled = async () => {
    try {
      const full = `<h1>${escapeHtml(title)}</h1>${html}`;
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([full], { type: "text/html" }),
          "text/plain": new Blob([postingText(html)], { type: "text/plain" }),
        }),
      ]);
      say("꾸밈째 복사했어요. 꾸밈을 받는 곳이면 굵기와 정렬이 같이 들어가요.");
    } catch {
      await copyPlain();
    }
  };

  return (
    <div className="pv-overlay" role="dialog" aria-modal="true" aria-label="미리보기">
      <header className="pv-bar">
        <strong className="pv-name">미리보기</strong>
        <div className="vp-modes pv-seg" role="radiogroup" aria-label="화면 폭">
          <button role="radio" aria-checked={view === "desk"} className={view === "desk" ? "on" : ""} onClick={() => setView("desk")}>
            컴퓨터
          </button>
          <button role="radio" aria-checked={view === "phone"} className={view === "phone" ? "on" : ""} onClick={() => setView("phone")}>
            휴대폰
          </button>
        </div>
        <div className="vp-modes pv-seg" role="radiogroup" aria-label="글자 크기">
          {SIZES.map((s) => (
            <button key={s.id} role="radio" aria-checked={size === s.id} className={size === s.id ? "on" : ""} onClick={() => setSize(s.id)}>
              {s.label}
            </button>
          ))}
        </div>
        <span className="pv-info hide-phone">
          {charsLabel(chars)} · 읽는 데 약 {minutes}분
        </span>
        <span className="pv-actions">
          <button className="small" onClick={copyPlain} title="문단마다 한 줄, 장면 나누기는 * * *">
            글만 복사
          </button>
          <button className="small hide-phone" onClick={copyStyled} title="굵게, 정렬 같은 꾸밈도 같이">
            꾸밈째 복사
          </button>
          <button className="small primary" onClick={onClose}>
            닫기
          </button>
        </span>
      </header>
      <div className="pv-scroll">
        <article className={`pv-page pv-${view} pv-size-${size}`}>
          <h1 className="pv-title">{title || "제목 없음"}</h1>
          {html ? (
            <div className="paper-body pv-body" dangerouslySetInnerHTML={{ __html: html }} />
          ) : (
            <p className="hint">아직 쓴 글이 없어요.</p>
          )}
        </article>
      </div>
    </div>
  );
}

function escapeHtml(t: string) {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
