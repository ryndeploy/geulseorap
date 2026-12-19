"use client";

// 내보내기 창: 범위(이 화 / 고른 화 / 작품 전체), 형식(텍스트, 워드, PDF), 특수 블록 모양, 메모 같이 넣기.
import { useEffect, useMemo, useState } from "react";
import { chaptersOf, getAllItems, topItems, type Chapter, type Item, type Piece, type Work } from "@/lib/storage";
import { textToHtml } from "../write/html";
import { runExport, type BlockMode, type ExportDoc, type ExportFormat } from "./exportFile";

type Scope = "one" | "pick" | "all";

const FORMATS: { id: ExportFormat; label: string; desc: string }[] = [
  { id: "docx", label: "워드 (.docx)", desc: "꾸밈이 그대로 남아요. 한글에서도 열려요." },
  { id: "pdf", label: "PDF", desc: "인쇄 창이 열리면 'PDF로 저장'을 고르세요." },
  { id: "txt", label: "텍스트 (.txt)", desc: "글자만 남아요. 다른 곳에 붙여 넣기 좋아요." },
];

type Props = {
  itemId: string;
  fontPt: number;
  onClose: () => void;
  say: (m: string) => void;
  current?: ExportDoc & { id: string }; // 에디터에 떠 있는 글(아직 저장 안 했어도 이걸로 내보내요)
};

const docOf = (i: Item): ExportDoc => ({ title: i.title, html: i.doc ?? textToHtml(i.body), note: i.note ?? "" });

export function ExportDialog({ itemId, fontPt, onClose, say, current }: Props) {
  const [all, setAll] = useState<Item[] | null>(null);
  const [scope, setScope] = useState<Scope | null>(null);
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [format, setFormat] = useState<ExportFormat>("docx");
  const [blocks, setBlocks] = useState<BlockMode>("shape");
  const [withNotes, setWithNotes] = useState(false);
  const [pageBreak, setPageBreak] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    getAllItems().then((items) => alive && setAll(items));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const ctx = useMemo(() => {
    if (!all) return null;
    const item = all.find((i) => i.id === itemId);
    if (!item) return null;
    const work = item.kind === "long" ? item : item.kind === "chapter" ? (all.find((i) => i.id === item.workId) as Work | undefined) : undefined;
    const groups = work ? chaptersOf(work, all) : [];
    const memos = work ? topItems(all).filter((i): i is Piece => i.kind === "memo" && i.attachedTo === work.id) : [];
    return { item, work, groups, memos, chapter: item.kind === "chapter" ? (item as Chapter) : undefined };
  }, [all, itemId]);

  if (!ctx) {
    return (
      <div className="bd-overlay" role="dialog" aria-modal="true" aria-label="내보내기">
        <div className="bd-box io-box">
          <header className="bd-head">
            <strong>내보내기</strong>
            <span className="bd-grow" />
            <button type="button" className="small" onClick={onClose}>
              닫기
            </button>
          </header>
          <p className="io-pad hint">{all ? "글을 찾지 못했어요." : "글을 읽는 중이에요."}</p>
        </div>
      </div>
    );
  }

  const { item, work, groups, memos, chapter } = ctx;
  const flat = groups.flatMap((g) => g.chapters);
  const sc: Scope = scope ?? (work ? (chapter ? "one" : "all") : "one");
  const pick = picked ?? new Set(chapter ? [chapter.id] : flat.map((c) => c.id));
  const chosen = !work ? [item] : sc === "one" && chapter ? [chapter] : sc === "all" ? flat : flat.filter((c) => pick.has(c.id));
  const whole = !!work && sc === "all";

  const toggle = (id: string) => {
    const next = new Set(pick);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setPicked(next);
  };

  const go = async () => {
    if (chosen.length === 0) return say("내보낼 화를 하나 이상 골라 주세요.");
    setBusy(true);
    try {
      const fileName = work ? (whole ? work.title || "제목 없는 작품" : chosen.length === 1 ? `${work.title} ${chosen[0].title}` : `${work.title} ${chosen.length}화`) : item.title || "제목 없음";
      const name = await runExport({
        fileName,
        heading: whole ? work?.title || "제목 없는 작품" : undefined,
        intro: whole ? work?.body : undefined,
        docs: chosen.map((c) => (current && c.id === current.id ? current : docOf(c))),
        extraNotes: whole ? [...(work?.note?.trim() ? [{ title: "작품 메모", body: work.note }] : []), ...memos.map((m) => ({ title: m.title, body: m.body }))] : [],
        format,
        blocks: format === "txt" ? "text" : blocks,
        withNotes,
        pageBreak,
        fontPt,
      });
      say(format === "pdf" ? "인쇄 창을 열었어요. 저장할 곳에서 'PDF로 저장'을 고르세요." : `${name} 파일을 내려받았어요.`);
      onClose();
    } catch {
      say("파일을 만들지 못했어요. 다시 해 주세요.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bd-overlay" role="dialog" aria-modal="true" aria-label="내보내기">
      <div className="bd-box io-box">
        <header className="bd-head">
          <strong>내보내기</strong>
          <span className="bd-desc">파일은 이 기기에 내려받아져요. 다른 곳으로 보내지 않아요.</span>
          <span className="bd-grow" />
          <button type="button" className="small" onClick={onClose}>
            닫기
          </button>
        </header>
        <div className="io-body">
          {work && (
            <section className="io-sec">
              <h3>무엇을</h3>
              <div className="io-chips" role="radiogroup" aria-label="내보낼 범위">
                {chapter && <Chip on={sc === "one"} onClick={() => setScope("one")} label={`이 화만 (${chapter.title || "제목 없음"})`} />}
                <Chip on={sc === "pick"} onClick={() => setScope("pick")} label="화 고르기" />
                <Chip on={sc === "all"} onClick={() => setScope("all")} label={`작품 전체 (${flat.length}화)`} />
              </div>
              {sc === "pick" && (
                <div className="io-pick">
                  <div className="io-pick-tools">
                    <button type="button" className="small" onClick={() => setPicked(new Set(flat.map((c) => c.id)))}>
                      모두 고르기
                    </button>
                    <button type="button" className="small" onClick={() => setPicked(new Set())}>
                      모두 빼기
                    </button>
                    <span className="hint">{pick.size}화 골랐어요</span>
                  </div>
                  {groups.map((g) => (
                    <div key={g.part.id} className="io-part">
                      <div className="io-part-name">{g.part.title}</div>
                      {g.chapters.map((c) => (
                        <label key={c.id} className="bd-check io-ch">
                          <input type="checkbox" checked={pick.has(c.id)} onChange={() => toggle(c.id)} />
                          {c.title || "제목 없음"}
                        </label>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
          <section className="io-sec">
            <h3>어떤 파일로</h3>
            <div className="io-formats" role="radiogroup" aria-label="파일 형식">
              {FORMATS.map((f) => (
                <button key={f.id} type="button" role="radio" aria-checked={format === f.id} className={`io-format${format === f.id ? " on" : ""}`} onClick={() => setFormat(f.id)}>
                  <b>{f.label}</b>
                  <span>{f.desc}</span>
                </button>
              ))}
            </div>
            <p className="hint io-note">한글(.hwp)로 쓰려면 워드 파일을 받아 한글에서 열고, 한글 파일로 저장하면 돼요.</p>
          </section>
          <section className="io-sec">
            <h3>더 고르기</h3>
            <div className="io-opts">
              <div className="io-opt">
                <span>특수 블록</span>
                <div className="io-chips" role="radiogroup" aria-label="특수 블록">
                  <Chip on={format !== "txt" && blocks === "shape"} disabled={format === "txt"} onClick={() => setBlocks("shape")} label="모양 그대로" />
                  <Chip on={format === "txt" || blocks === "text"} onClick={() => setBlocks("text")} label="글로 바꾸기" />
                </div>
              </div>
              {format === "txt" && <p className="hint">텍스트 파일에는 모양을 담을 수 없어서 글로 바꿔 넣어요.</p>}
              <label className="bd-check">
                <input type="checkbox" checked={withNotes} onChange={(e) => setWithNotes(e.target.checked)} />
                메모도 같이 넣기{whole && memos.length > 0 ? ` (붙인 메모 ${memos.length}개 포함)` : ""}
              </label>
              {format !== "txt" && (
                <label className="bd-check">
                  <input type="checkbox" checked={pageBreak} onChange={(e) => setPageBreak(e.target.checked)} />
                  화마다 새 쪽에서 시작하기
                </label>
              )}
            </div>
          </section>
        </div>
        <footer className="bd-foot">
          <span className="hint">{chosen.length === 1 ? `"${chosen[0].title || "제목 없음"}"` : `${chosen.length}화`}</span>
          <span className="bd-grow" />
          <button type="button" onClick={onClose}>
            닫기
          </button>
          <button type="button" className="primary" disabled={busy || chosen.length === 0} onClick={go}>
            {busy ? "만드는 중" : format === "pdf" ? "인쇄 창 열기" : "내려받기"}
          </button>
        </footer>
      </div>
    </div>
  );
}

function Chip({ on, label, onClick, disabled }: { on: boolean; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" role="radio" aria-checked={on} disabled={disabled} className={`io-chip${on ? " on" : ""}`} onClick={onClick}>
      {label}
    </button>
  );
}
