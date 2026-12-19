"use client";

import Link from "next/link";
import { useState } from "react";
import { chaptersOf, topItems, trashItem, type Work } from "@/lib/storage";
import { charsLabel, quoted, whenLabel } from "../components/format";
import { MoreMenu } from "../components/MoreMenu";
import { useNewPiece } from "../components/NewPiece";
import { countChars, useSettings } from "../components/Settings";
import { useStorage } from "../components/StorageContext";
import { useNow } from "../components/useNow";
import { ImportDialog } from "../io/ImportDialog";

type Sort = "updated" | "created" | "title";

export function WorkList() {
  const { items, loaded, refresh, say } = useStorage();
  const { settings } = useSettings();
  const openNew = useNewPiece();
  const now = useNow();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("updated");
  const [importing, setImporting] = useState(false);

  const works = topItems(items).filter((i): i is Work => i.kind === "long");
  const q = query.trim().toLowerCase();
  const list = works
    .filter((w) => !q || w.title.toLowerCase().includes(q) || w.body.toLowerCase().includes(q))
    .sort((a, b) =>
      sort === "title" ? a.title.localeCompare(b.title, "ko") : sort === "created" ? b.createdAt - a.createdAt : b.updatedAt - a.updatedAt,
    );

  return (
    <main className="page page-wide">
      <div className="page-head">
        <h1>장편</h1>
        <span className="row head-actions">
          <button className="small" onClick={() => setImporting(true)}>
            불러오기
          </button>
          <button className="primary" onClick={() => openNew("long")}>
            + 새 장편
          </button>
        </span>
      </div>
      {importing && <ImportDialog onClose={() => setImporting(false)} />}
      <p className="lead">여러 화로 이어지는 긴 글을 작품, 부, 화로 나눠 정리하는 서랍이에요. 작품을 누르면 부와 화 목록이 나와요.</p>

      {loaded && works.length === 0 ? (
        <section className="card empty">
          <p>아직 장편이 없어요.</p>
          <div className="row">
            <button className="primary" onClick={() => openNew("long")}>
              + 새 장편
            </button>
          </div>
        </section>
      ) : (
        <>
          <div className="toolbar">
            <input
              className="search-input"
              type="search"
              placeholder="작품 이름이나 소개로 찾기"
              aria-label="찾기"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="순서">
              <option value="updated">최근에 쓴 순</option>
              <option value="created">최근에 만든 순</option>
              <option value="title">제목 순</option>
            </select>
          </div>
          {list.length === 0 ? (
            <p className="hint">맞는 작품이 없어요.</p>
          ) : (
            <div className="piece-grid">
              {list.map((w) => {
                const groups = chaptersOf(w, items);
                const flat = groups.flatMap((g) => g.chapters.map((c) => ({ c, part: g.part })));
                const last = flat.find((x) => x.c.id === w.lastChapterId) ?? flat[flat.length - 1];
                const chars = flat.reduce((n, x) => n + countChars(x.c.body, settings.countSpaces), 0);
                const href = `/long/work/?id=${encodeURIComponent(w.id)}`;
                return (
                  <article key={w.id} className="piece-card">
                    <div className="piece-top">
                      <Link href={href} className="piece-title">
                        {w.title}
                      </Link>
                      <MoreMenu
                        items={[
                          {
                            label: "작품 전체를 휴지통으로",
                            danger: true,
                            onClick: async () => {
                              await trashItem(w.id);
                              await refresh();
                              say(`${quoted(w.title, "을/를", "제목 없는 작품")} 휴지통으로 옮겼어요. 안의 화도 같이 옮겨졌고, 휴지통에서 되살릴 수 있어요.`);
                            },
                          },
                        ]}
                      />
                    </div>
                    <Link href={href} className="piece-body">
                      {w.body.trim() ? w.body.trim().split("\n")[0] : <span className="hint">작품 소개가 아직 없어요.</span>}
                    </Link>
                    <span className="work-stats">
                      부 {w.parts.length}개 · 화 {flat.length}개 · {charsLabel(chars)}
                    </span>
                    <div className="piece-foot">
                      <span className="piece-meta">
                        {last ? `${last.part.title} · ${last.c.title}` : "화가 없어요"} · {now ? whenLabel(w.updatedAt, now) : ""}
                      </span>
                      {last && (
                        <Link href={`/write/?id=${encodeURIComponent(last.c.id)}`} className="small-link">
                          이어 쓰기 →
                        </Link>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </main>
  );
}
