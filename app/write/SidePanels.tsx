"use client";

// 쓰기 화면 양옆 칸.
// 왼쪽: 장편의 화 목록(부마다 화가 순서대로). 누르면 그 화로 가고, + 로 화를 더해요.
// 오른쪽: 메모. 이 글에만 붙는 메모, 장편이면 작품 전체 메모와 작품에 붙인 메모장 글까지.
import type { Chapter, Part, Piece, Work } from "@/lib/storage";
import { charsLabel } from "../components/format";

type ListProps = {
  work: Work;
  groups: { part: Part; chapters: Chapter[] }[];
  currentId: string;
  currentChars: number;
  countOf: (text: string) => number;
  onOpen: (id: string) => void;
  onAdd: (partId: string) => void;
  onClose: () => void;
};

export function ChapterPanel({ work, groups, currentId, currentChars, countOf, onOpen, onAdd, onClose }: ListProps) {
  const order = new Map(groups.flatMap((g) => g.chapters).map((c, i) => [c.id, i + 1]));
  const numbered = groups.map((g) => ({ ...g, chapters: g.chapters.map((c) => ({ c, no: order.get(c.id) ?? 0 })) }));
  return (
    <aside className="ed-side ed-side-left" aria-label="화 목록">
      <div className="side-head">
        <strong title={work.title}>{work.title || "제목 없는 작품"}</strong>
        <button className="small icon-btn" aria-label="화 목록 닫기" onClick={onClose}>
          ×
        </button>
      </div>
      <div className="side-scroll">
        {numbered.map((g) => (
          <section key={g.part.id} className="side-part">
            <div className="side-part-head">
              <span>{g.part.title}</span>
              <button className="small" onClick={() => onAdd(g.part.id)} title={`${g.part.title} 끝에 새 화 더하기`}>
                + 화
              </button>
            </div>
            {g.chapters.length === 0 ? (
              <p className="hint side-empty">아직 화가 없어요.</p>
            ) : (
              <ol className="side-list">
                {g.chapters.map(({ c, no }) => {
                  const here = c.id === currentId;
                  return (
                    <li key={c.id}>
                      <button
                        className={here ? "side-item here" : "side-item"}
                        aria-current={here ? "page" : undefined}
                        onClick={() => !here && onOpen(c.id)}
                      >
                        <span className="side-no">{no}</span>
                        <span className="side-title">{c.title || "제목 없는 화"}</span>
                        <span className="side-count">{charsLabel(here ? currentChars : countOf(c.body))}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        ))}
      </div>
    </aside>
  );
}

type NoteProps = {
  work?: Work;
  note: string;
  setNote: (v: string) => void;
  workNote: string;
  setWorkNote: (v: string) => void;
  attached: Piece[];
  onOpen: (id: string) => void;
  onClose: () => void;
};

export function NotePanel({ work, note, setNote, workNote, setWorkNote, attached, onOpen, onClose }: NoteProps) {
  const here = work ? "이 화 메모" : "이 글 메모";
  return (
    <aside className="ed-side ed-side-right" aria-label="메모">
      <div className="side-head">
        <strong>메모</strong>
        <button className="small icon-btn" aria-label="메모 닫기" onClick={onClose}>
          ×
        </button>
      </div>
      <div className="side-scroll">
        <label className="side-note">
          <span>{here}</span>
          <textarea
            value={note}
            placeholder={work ? "이 화에서 챙길 것, 복선, 고칠 곳을 적어 두세요." : "줄거리, 고칠 곳, 떠오른 생각을 적어 두세요."}
            onChange={(e) => setNote(e.target.value)}
            rows={8}
          />
        </label>
        {work ? (
          <label className="side-note">
            <span>작품 전체 메모</span>
            <textarea
              value={workNote}
              placeholder="모든 화에서 같이 보여요. 인물 이름, 설정, 큰 줄거리를 적어 두세요."
              onChange={(e) => setWorkNote(e.target.value)}
              rows={8}
            />
          </label>
        ) : null}
        {work ? (
          <section className="side-attached">
            <span className="side-label">작품에 붙인 메모장 글 {attached.length}개</span>
            {attached.length === 0 ? (
              <p className="hint">메모장의 글을 이 작품에 붙이면 여기서 같이 볼 수 있어요.</p>
            ) : (
              attached.map((m) => (
                <details key={m.id} className="side-memo">
                  <summary>{m.title || "제목 없음"}</summary>
                  <p>{m.body || "비어 있는 메모예요."}</p>
                  <button className="small" onClick={() => onOpen(m.id)}>
                    이 메모 열어서 고치기
                  </button>
                </details>
              ))
            )}
          </section>
        ) : null}
        <p className="hint side-foot">
          메모는 본문 글자 수에 들어가지 않고, 이 브라우저에 글과 같이 저장돼요.
        </p>
      </div>
    </aside>
  );
}
