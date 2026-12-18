"use client";

import Link from "next/link";
import { useState } from "react";
import type { Summary } from "@/lib/summary";
import { charsLabel, whenLabel } from "./format";

const FILTERS = [
  { key: "all", label: "전체" },
  { key: "long", label: "장편" },
  { key: "short", label: "단편" },
  { key: "ssul", label: "썰" },
  { key: "memo", label: "메모" },
] as const;

const PAGE = 8;

// 쓰는 중인 글 목록. 최근에 고친 순서예요.
export function RecentList({ list, now }: { list: Summary[]; now: number }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const [shown, setShown] = useState(PAGE);
  const picked = filter === "all" ? list : list.filter((s) => s.kind === filter);

  return (
    <>
      <div className="chips" role="tablist" aria-label="종류">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            role="tab"
            aria-selected={filter === f.key}
            className={filter === f.key ? "chip on" : "chip"}
            onClick={() => {
              setFilter(f.key);
              setShown(PAGE);
            }}
          >
            {f.label}
          </button>
        ))}
      </div>
      {picked.length === 0 ? (
        <p className="hint">이 종류의 글은 아직 없어요.</p>
      ) : (
        <ul className="recent">
          {picked.slice(0, shown).map((s) => (
            <li key={s.id}>
              <Link href={`/write/?id=${encodeURIComponent(s.openId)}`} className="recent-row">
                <span className={`kind kind-${s.kind}`}>{s.kindLabel}</span>
                <span className="recent-main">
                  <span className="recent-title">{s.title}</span>
                  {s.where && <span className="recent-where">{s.where}</span>}
                </span>
                <span className="recent-meta">
                  {charsLabel(s.chars)}
                  <br />
                  {now ? whenLabel(s.updatedAt, now) : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {picked.length > shown && (
        <button className="text" onClick={() => setShown(shown + PAGE)}>
          {picked.length - shown}개 더 보기
        </button>
      )}
    </>
  );
}
