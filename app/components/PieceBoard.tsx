"use client";

// 단편, 썰, 메모장 목록. 같은 틀에 종류마다 조금씩 다른 기능이 붙어요.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { changePieceKind, KIND_LABEL, topItems, trashItem, type Piece, type PieceKind, type Work } from "@/lib/storage";
import { charsLabel, quoted, whenLabel } from "./format";
import { MoreMenu } from "./MoreMenu";
import { AttachSheet, TagSheet, ToChapterSheet } from "./MoveSheets";
import { useNewPiece } from "./NewPiece";
import { countChars, useSettings } from "./Settings";
import { useStorage } from "./StorageContext";
import { ImportDialog } from "../io/ImportDialog";
import { useNow } from "./useNow";

const TEXT: Record<PieceKind, { title: string; lead: string; empty: string }> = {
  short: {
    title: "단편",
    lead: "한 편으로 끝나는 글을 모아 두는 서랍이에요.",
    empty: "아직 단편이 없어요.",
  },
  ssul: {
    title: "썰",
    lead: "짧은 썰과 아이디어를 모아 두는 서랍이에요. 태그로 묶어 보고, 키우고 싶은 썰은 단편이나 장편으로 옮길 수 있어요.",
    empty: "아직 썰이 없어요.",
  },
  memo: {
    title: "메모장",
    lead: "설정, 자료, 할 일을 적어 두는 곳이에요. 메모를 장편 작품에 붙여 두면 작품 화면에서 같이 보여요.",
    empty: "아직 메모가 없어요.",
  },
};

type Sort = "updated" | "created" | "title";
type Pop = { type: "tags" | "chapter" | "attach"; piece: Piece } | null;

function preview(body: string, lines: number) {
  return body
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, lines)
    .join(" ");
}

export function PieceBoard({ kind }: { kind: PieceKind }) {
  const { items, loaded, refresh, say } = useStorage();
  const { settings } = useSettings();
  const openNew = useNewPiece();
  const router = useRouter();
  const now = useNow();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("updated");
  const [tag, setTag] = useState<string>("");
  const [workFilter, setWorkFilter] = useState<string>("");
  const [pop, setPop] = useState<Pop>(null);
  const t = TEXT[kind];
  const [importing, setImporting] = useState(false);

  const top = topItems(items);
  const works = top.filter((i): i is Work => i.kind === "long");
  const workName = new Map(works.map((w) => [w.id, w.title]));
  const all = top.filter((i): i is Piece => i.kind === kind);

  const tagMap = new Map<string, number>();
  for (const p of all) for (const x of p.tags) tagMap.set(x, (tagMap.get(x) ?? 0) + 1);
  const tagCounts = [...tagMap.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ko"));

  const q = query.trim().toLowerCase();
  const list = all
    .filter((p) => !q || p.title.toLowerCase().includes(q) || p.body.toLowerCase().includes(q))
    .filter((p) => !tag || p.tags.includes(tag))
    .filter((p) => {
      if (kind !== "memo" || !workFilter) return true;
      if (workFilter === "none") return !p.attachedTo || !workName.has(p.attachedTo);
      return p.attachedTo === workFilter;
    })
    .sort((a, b) =>
      sort === "title"
        ? a.title.localeCompare(b.title, "ko")
        : sort === "created"
          ? b.createdAt - a.createdAt
          : b.updatedAt - a.updatedAt,
    );

  const throwAway = async (p: Piece) => {
    await trashItem(p.id);
    await refresh();
    say(`${quoted(p.title, "을/를")} 휴지통으로 옮겼어요. 휴지통에서 되살릴 수 있어요.`);
  };

  const toShort = async (p: Piece) => {
    await changePieceKind(p.id, "short");
    await refresh();
    say(`${quoted(p.title, "을/를")} 단편으로 옮겼어요. 단편 서랍에 있어요.`);
  };

  return (
    <main className="page page-wide">
      <div className="page-head">
        <h1>{t.title}</h1>
        <span className="row head-actions">
          <button className="small" onClick={() => setImporting(true)}>
            불러오기
          </button>
          <button className="primary" onClick={() => openNew(kind)}>
            + 새 {KIND_LABEL[kind]}
          </button>
        </span>
      </div>
      {importing && <ImportDialog piece={kind} onClose={() => setImporting(false)} />}
      <p className="lead">{t.lead}</p>

      {loaded && all.length === 0 ? (
        <section className="card empty">
          <p>{t.empty}</p>
          <div className="row">
            <button className="primary" onClick={() => openNew(kind)}>
              + 새 {KIND_LABEL[kind]}
            </button>
          </div>
        </section>
      ) : (
        <>
          <div className="toolbar">
            <input
              className="search-input"
              type="search"
              placeholder="제목이나 본문으로 찾기"
              aria-label="찾기"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {kind === "memo" && works.length > 0 && (
              <select value={workFilter} onChange={(e) => setWorkFilter(e.target.value)} aria-label="붙인 작품">
                <option value="">모든 메모</option>
                <option value="none">작품에 안 붙인 메모</option>
                {works.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.title}에 붙인 메모
                  </option>
                ))}
              </select>
            )}
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="순서">
              <option value="updated">최근에 고친 순</option>
              <option value="created">최근에 만든 순</option>
              <option value="title">제목 순</option>
            </select>
          </div>

          {tagCounts.length > 0 && (
            <div className="chips" role="tablist" aria-label="태그">
              <button role="tab" aria-selected={!tag} className={!tag ? "chip on" : "chip"} onClick={() => setTag("")}>
                전체 {all.length}
              </button>
              {tagCounts.map(([x, n]) => (
                <button
                  key={x}
                  role="tab"
                  aria-selected={tag === x}
                  className={tag === x ? "chip on" : "chip"}
                  onClick={() => setTag(tag === x ? "" : x)}
                >
                  #{x} {n}
                </button>
              ))}
            </div>
          )}

          {list.length === 0 ? (
            <p className="hint">맞는 글이 없어요.</p>
          ) : (
            <div className={kind === "ssul" ? "piece-grid small" : "piece-grid"}>
              {list.map((p) => (
                <article key={p.id} className="piece-card">
                  <div className="piece-top">
                    <Link href={`/write/?id=${encodeURIComponent(p.id)}`} className="piece-title">
                      {p.title || "제목 없음"}
                    </Link>
                    <MoreMenu
                      items={[
                        { label: "태그 고치기", onClick: () => setPop({ type: "tags", piece: p }) },
                        { label: "단편으로 옮기기", onClick: () => toShort(p), hidden: kind !== "ssul" },
                        {
                          label: "장편의 화로 옮기기",
                          onClick: () => setPop({ type: "chapter", piece: p }),
                          hidden: kind === "memo",
                        },
                        { label: "작품에 붙이기", onClick: () => setPop({ type: "attach", piece: p }), hidden: kind !== "memo" },
                        { label: "휴지통으로 버리기", onClick: () => throwAway(p), danger: true },
                      ]}
                    />
                  </div>
                  <Link href={`/write/?id=${encodeURIComponent(p.id)}`} className="piece-body">
                    {preview(p.body, kind === "ssul" ? 4 : 3) || <span className="hint">아직 비어 있어요.</span>}
                  </Link>
                  {kind === "memo" && p.attachedTo && workName.has(p.attachedTo) && (
                    <Link href={`/long/work/?id=${encodeURIComponent(p.attachedTo)}`} className="attached">
                      붙인 작품: {workName.get(p.attachedTo)}
                    </Link>
                  )}
                  {p.tags.length > 0 && (
                    <div className="tags">
                      {p.tags.map((x) => (
                        <button key={x} className="tag" onClick={() => setTag(x)}>
                          #{x}
                        </button>
                      ))}
                    </div>
                  )}
                  <span className="piece-meta">
                    {charsLabel(countChars(p.body, settings.countSpaces))} · {now ? whenLabel(p.updatedAt, now) : ""}
                  </span>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {pop?.type === "tags" && <TagSheet piece={pop.piece} onClose={() => setPop(null)} />}
      {pop?.type === "attach" && <AttachSheet memo={pop.piece} onClose={() => setPop(null)} />}
      {pop?.type === "chapter" && (
        <ToChapterSheet
          piece={pop.piece}
          onClose={() => setPop(null)}
          onDone={(workId) => {
            setPop(null);
            router.push(`/long/work/?id=${encodeURIComponent(workId)}`);
          }}
        />
      )}
    </main>
  );
}
