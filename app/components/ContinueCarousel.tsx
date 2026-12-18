"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { Summary } from "@/lib/summary";
import { charsLabel, whenLabel } from "./format";

// 최근에 쓰던 글을 옆으로 넘겨 보는 카드. 폰에서는 손가락으로 밀고,
// 컴퓨터에서는 양옆 화살표로 넘겨요.
export function ContinueCarousel({ list, now }: { list: Summary[]; now: number }) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  const onScroll = () => {
    const el = track.current;
    if (!el || !el.firstElementChild) return;
    const w = (el.firstElementChild as HTMLElement).offsetWidth + 12;
    setIndex(Math.round(el.scrollLeft / w));
  };

  const go = (to: number) => {
    const el = track.current;
    if (!el || !el.firstElementChild) return;
    const w = (el.firstElementChild as HTMLElement).offsetWidth + 12;
    const next = Math.max(0, Math.min(list.length - 1, to));
    el.scrollTo({ left: next * w, behavior: "smooth" });
  };

  return (
    <div className="carousel">
      <div className="carousel-track" ref={track} onScroll={onScroll}>
        {list.map((s) => (
          <Link key={s.id} href={`/write/?id=${encodeURIComponent(s.openId)}`} className="continue-card">
            <span className={`kind kind-${s.kind}`}>{s.kindLabel}</span>
            <strong className="continue-title">{s.title}</strong>
            {s.where && <span className="continue-where">{s.where}</span>}
            <p className="continue-line">{s.lastLine || "아직 비어 있어요. 첫 문장을 써 보세요."}</p>
            <span className="continue-meta">
              {charsLabel(s.chars)} · {now ? whenLabel(s.updatedAt, now) : ""}
            </span>
            <span className="continue-go">이어 쓰기 →</span>
          </Link>
        ))}
      </div>
      {list.length > 1 && (
        <div className="carousel-nav">
          <button className="small" onClick={() => go(index - 1)} disabled={index === 0} aria-label="이전 글">
            ←
          </button>
          <div className="dots" aria-hidden="true">
            {list.map((s, i) => (
              <span key={s.id} className={i === index ? "on" : ""} />
            ))}
          </div>
          <button
            className="small"
            onClick={() => go(index + 1)}
            disabled={index >= list.length - 1}
            aria-label="다음 글"
          >
            →
          </button>
        </div>
      )}
    </div>
  );
}
