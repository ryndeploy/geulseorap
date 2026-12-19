"use client";

// 특수 블록 고르는 창과 고치는 창. 왼쪽에서 칸을 채우면 오른쪽에 바로 모양이 보여요.
import { useEffect, useRef, useState } from "react";
import { DOMSerializer } from "@tiptap/pm/model";
import { BLOCKS, BLOCK_COLORS, KINDS, blockSpec, cloneData, isColor, type BlockData, type Kind, type Row } from "./blocks";

export type BlockStart = { kind?: Kind; data?: BlockData; pos?: number };

type Props = {
  start: BlockStart;
  onInsert: (kind: Kind, data: BlockData) => void;
  onUpdate: (pos: number, kind: Kind, data: BlockData) => void;
  onDelete: (pos: number) => void;
  onClose: () => void;
};

const emptyRow = (): Row => ({ name: "", text: "", meta: "", me: false, reply: false });

export function BlockDialog({ start, onInsert, onUpdate, onDelete, onClose }: Props) {
  const editing = typeof start.pos === "number";
  const [kind, setKind] = useState<Kind | null>(start.kind ?? null);
  const [data, setData] = useState<BlockData | null>(start.data ? cloneData(start.data) : null);
  const [sure, setSure] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const pick = (k: Kind) => {
    setKind(k);
    setData(cloneData(BLOCKS[k].sample));
  };

  return (
    <div className="bd-overlay" role="dialog" aria-modal="true" aria-label={kind ? `${BLOCKS[kind].label} ${editing ? "고치기" : "넣기"}` : "특수 블록 넣기"}>
      <div className="bd-box">
        {!kind || !data ? (
          <Picker onPick={pick} onClose={onClose} />
        ) : (
          <>
            <header className="bd-head">
              <strong>
                {BLOCKS[kind].label} {editing ? "고치기" : "넣기"}
              </strong>
              <span className="bd-desc">{BLOCKS[kind].desc}</span>
              <span className="bd-grow" />
              {!editing && (
                <button type="button" className="small" onClick={() => setKind(null)}>
                  다른 블록 고르기
                </button>
              )}
            </header>
            <div className="bd-main">
              <Form kind={kind} data={data} setData={setData} />
              <div className="bd-preview">
                <div className="bd-preview-label">이렇게 보여요</div>
                <Preview kind={kind} data={data} />
              </div>
            </div>
            <footer className="bd-foot">
              {editing ? (
                sure ? (
                  <span className="bd-sure">
                    이 블록을 지울까요?
                    <button type="button" className="small" onClick={() => setSure(false)}>
                      그만두기
                    </button>
                    <button type="button" className="small danger" onClick={() => onDelete(start.pos as number)}>
                      지우기
                    </button>
                  </span>
                ) : (
                  <button type="button" className="small" onClick={() => setSure(true)}>
                    블록 지우기
                  </button>
                )
              ) : (
                <button type="button" className="small" onClick={() => setData(blank(kind))}>
                  예시 비우기
                </button>
              )}
              <span className="bd-grow" />
              <button type="button" onClick={onClose}>
                닫기
              </button>
              <button type="button" className="primary" onClick={() => (editing ? onUpdate(start.pos as number, kind, data) : onInsert(kind, data))}>
                {editing ? "바꾸기" : "넣기"}
              </button>
            </footer>
          </>
        )}
      </div>
    </div>
  );
}

function blank(kind: Kind): BlockData {
  const spec = BLOCKS[kind];
  return { title: "", sub: "", body: "", meta: "", hide: false, color: "", rows: spec.rows ? [emptyRow()] : [] };
}

function Picker({ onPick, onClose }: { onPick: (k: Kind) => void; onClose: () => void }) {
  return (
    <>
      <header className="bd-head">
        <strong>특수 블록 넣기</strong>
        <span className="bd-desc">소설 속에 댓글창, 메신저, 뉴스 같은 화면을 넣어요. 넣은 뒤에도 고칠 수 있어요.</span>
        <span className="bd-grow" />
        <button type="button" className="small" onClick={onClose}>
          닫기
        </button>
      </header>
      <ul className="bd-grid">
        {KINDS.map((k) => (
          <li key={k}>
            <button type="button" className="bd-kind" onClick={() => onPick(k)}>
              <span className="bd-mark" aria-hidden="true">
                {BLOCKS[k].mark}
              </span>
              <span className="bd-kind-text">
                <b>{BLOCKS[k].label}</b>
                <span>{BLOCKS[k].desc}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function Preview({ kind, data }: { kind: Kind; data: BlockData }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!box.current) return;
    const { dom } = DOMSerializer.renderSpec(document, blockSpec(kind, data));
    box.current.replaceChildren(dom);
  }, [kind, data]);
  return <div className="bd-preview-page" ref={box} />;
}

function Form({ kind, data, setData }: { kind: Kind; data: BlockData; setData: (d: BlockData) => void }) {
  const spec = BLOCKS[kind];
  const set = (patch: Partial<BlockData>) => setData({ ...data, ...patch });
  const setRow = (i: number, patch: Partial<Row>) => set({ rows: data.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const move = (i: number, by: number) => {
    const j = i + by;
    if (j < 0 || j >= data.rows.length) return;
    const rows = data.rows.slice();
    [rows[i], rows[j]] = [rows[j], rows[i]];
    set({ rows });
  };
  const rs = spec.rows;
  const keys = Object.keys(spec.fields) as (keyof typeof spec.fields)[];
  const fieldsOf = (after: boolean) =>
    keys.map((key) => {
      const f = spec.fields[key];
      if (!f || !!f.after !== after) return null;
      return (
          <label key={key} className="bd-field">
            <span>{f.label}</span>
            {f.long ? (
              <textarea rows={3} value={data[key]} placeholder={f.placeholder} onChange={(e) => set({ [key]: e.target.value })} />
            ) : (
              <input value={data[key]} placeholder={f.placeholder} onChange={(e) => set({ [key]: e.target.value })} />
            )}
          </label>
      );
    });

  return (
    <div className="bd-form">
      {fieldsOf(false)}
      {spec.color && <ColorRow label={spec.color} value={data.color} onChange={(color) => set({ color })} />}
      {spec.hide && (
        <label className="bd-check">
          <input type="checkbox" checked={data.hide} onChange={(e) => set({ hide: e.target.checked })} />
          {spec.hide}
        </label>
      )}
      {rs && (
        <div className="bd-rows">
          <div className="bd-rows-head">
            {rs.label} {data.rows.length}개
          </div>
          {data.rows.map((r, i) => (
            <div key={i} className="bd-row">
              <div className="bd-row-top">
                <span className="bd-row-no">{i + 1}</span>
                {rs.me && (
                  <span className="bd-seg" role="radiogroup" aria-label="누가 보낸 말">
                    <button type="button" role="radio" aria-checked={!r.me} className={!r.me ? "on" : ""} onClick={() => setRow(i, { me: false })}>
                      상대
                    </button>
                    <button type="button" role="radio" aria-checked={r.me} className={r.me ? "on" : ""} onClick={() => setRow(i, { me: true })}>
                      나
                    </button>
                  </span>
                )}
                {rs.reply && (
                  <label className="bd-check">
                    <input type="checkbox" checked={r.reply} onChange={(e) => setRow(i, { reply: e.target.checked })} />
                    답글
                  </label>
                )}
                <span className="bd-grow" />
                <button type="button" className="bd-icon" title="위로" aria-label={`${i + 1}번 위로`} disabled={i === 0} onClick={() => move(i, -1)}>
                  ↑
                </button>
                <button type="button" className="bd-icon" title="아래로" aria-label={`${i + 1}번 아래로`} disabled={i === data.rows.length - 1} onClick={() => move(i, 1)}>
                  ↓
                </button>
                <button type="button" className="bd-icon" title="빼기" aria-label={`${i + 1}번 빼기`} onClick={() => set({ rows: data.rows.filter((_, j) => j !== i) })}>
                  ×
                </button>
              </div>
              {rs.name && !(rs.me && r.me) && <input aria-label={rs.name} placeholder={rs.name} value={r.name} onChange={(e) => setRow(i, { name: e.target.value })} />}
              {rs.long ? (
                <textarea rows={2} aria-label={rs.text} placeholder={rs.text} value={r.text} onChange={(e) => setRow(i, { text: e.target.value })} />
              ) : (
                <input aria-label={rs.text} placeholder={rs.text} value={r.text} onChange={(e) => setRow(i, { text: e.target.value })} />
              )}
              {rs.meta && <input className="bd-meta-in" aria-label={rs.meta} placeholder={rs.meta} value={r.meta} onChange={(e) => setRow(i, { meta: e.target.value })} />}
            </div>
          ))}
          <button
            type="button"
            className="bd-add"
            onClick={() => {
              const last = data.rows[data.rows.length - 1];
              set({ rows: [...data.rows, { ...emptyRow(), me: rs.me ? !(last?.me ?? true) : false }] });
            }}
          >
            + {rs.add}
          </button>
        </div>
      )}
      {fieldsOf(true)}
    </div>
  );
}

// 블록 색: 자주 쓰는 색 칸과 아무 색이나 고르는 칸. 빈 값이면 기본색이에요.
function ColorRow({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const current = isColor(value) ? value : BLOCK_COLORS[0].value;
  return (
    <div className="bd-field">
      <span>{label}</span>
      <div className="bd-colors" role="radiogroup" aria-label={label}>
        {BLOCK_COLORS.map((c, i) => {
          const on = current === c.value;
          return (
            <button
              key={c.value}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={i === 0 ? `${c.label} (기본)` : c.label}
              title={i === 0 ? `${c.label} (기본)` : c.label}
              className={`bd-swatch${on ? " on" : ""}`}
              style={{ background: c.value }}
              onClick={() => onChange(i === 0 ? "" : c.value)}
            />
          );
        })}
        <label className="bd-custom" title="다른 색 고르기">
          <input type="color" value={current} onChange={(e) => onChange(e.target.value.toLowerCase())} aria-label="다른 색 고르기" />
          다른 색
        </label>
      </div>
    </div>
  );
}
