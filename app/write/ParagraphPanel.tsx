"use client";

// 문단 꾸미기 창. 바꾸는 순간 글에 바로 들어가고, 맨 위 예시 문단에서도 모양이 보여요.
// "바꾸기 전으로"는 창을 열었을 때의 모양으로 되돌려요.
import { useState } from "react";
import type { Editor } from "@tiptap/react";
import { Sheet } from "../components/MoreMenu";
import { ALIGNS, DEFAULT_FORMAT, formatStyle, type Align, type ParagraphFormat } from "./paragraphFormat";
import { NumberChip } from "./NumberChip";

type Full = { [K in keyof ParagraphFormat]: NonNullable<ParagraphFormat[K]> };
type Snapshot = { pos: number; attrs: Record<string, unknown> }[];

const SHORT: Record<Align, string> = {
  justify: "양쪽",
  left: "왼쪽",
  center: "가운데",
  right: "오른쪽",
  distribute: "배분",
  divide: "나눔",
};
const SPACING = [
  { label: "좁게", value: 130 },
  { label: "보통", value: 160 },
  { label: "넓게", value: 200 },
];
const SAMPLE =
  "비가 그친 뒤에도 정류장 지붕에서는 물방울이 떨어졌다. 그는 우산을 접으며 아무 말도 하지 않았다. 버스가 오려면 아직 한참 남아 있었고, 두 사람은 같은 쪽을 보고 서 있었다.";

// 지금 고른 문단들(본문, 소제목)의 자리와 모양을 기억해요.
function snapshot(editor: Editor): Snapshot {
  const { from, to } = editor.state.selection;
  const out: Snapshot = [];
  editor.state.doc.nodesBetween(from, to, (node, pos) => {
    if (node.type.name === "paragraph" || node.type.name === "heading") {
      out.push({ pos, attrs: { ...node.attrs } });
      return false;
    }
    return true;
  });
  return out;
}

function readFormat(attrs: Record<string, unknown> | undefined): Full {
  const out = { ...DEFAULT_FORMAT } as Full;
  if (!attrs) return out;
  for (const k of Object.keys(out) as (keyof Full)[]) {
    if (attrs[k] != null) (out as Record<string, unknown>)[k] = attrs[k];
  }
  return out;
}

// 기본값과 같은 것은 비워서 저장해요(글이 가벼워져요).
function toAttrs(f: Full): Partial<ParagraphFormat> {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(DEFAULT_FORMAT) as (keyof Full)[]) {
    out[k] = f[k] === DEFAULT_FORMAT[k] ? null : f[k];
  }
  return out as Partial<ParagraphFormat>;
}

export function ParagraphPanel({ editor, fontPt, onClose }: { editor: Editor; fontPt: number; onClose: () => void }) {
  const [before] = useState(() => snapshot(editor));
  const [f, setF] = useState<Full>(() => readFormat(before[0]?.attrs));
  const many = before.length > 1;

  const apply = (next: Full) => {
    setF(next);
    editor.chain().setParagraphFormat(toAttrs(next)).run();
  };
  const set = <K extends keyof Full>(key: K, value: Full[K]) => apply({ ...f, [key]: value });

  const revert = () => {
    const tr = editor.state.tr;
    for (const s of before) {
      const node = tr.doc.nodeAt(s.pos);
      if (node) tr.setNodeMarkup(s.pos, undefined, s.attrs);
    }
    editor.view.dispatch(tr);
    setF(readFormat(before[0]?.attrs));
  };

  const firstMode = f.firstLine > 0 ? "indent" : f.firstLine < 0 ? "hang" : "normal";
  const firstSize = Math.abs(f.firstLine) || fontPt;
  const setFirst = (mode: "normal" | "indent" | "hang", size = firstSize) =>
    set("firstLine", mode === "normal" ? 0 : mode === "indent" ? size : -size);

  const slider = (key: "marginLeft" | "marginRight" | "spaceBefore" | "spaceAfter", label: string, max: number) => (
    <div className="pp-slider">
      <span className="pp-slider-label">{label}</span>
      <input
        type="range"
        min={0}
        max={max}
        step={1}
        value={Math.min(max, f[key])}
        aria-label={label}
        onChange={(e) => set(key, Number(e.target.value))}
      />
      <NumberChip value={f[key]} unit="pt" min={0} max={200} label={label} onChange={(n) => set(key, n)} />
    </div>
  );

  const previewStyle = formatStyle(toAttrs(f));

  return (
    <Sheet title="문단 꾸미기" onClose={onClose}>
      <div className="pp">
        <div className="pp-preview" aria-hidden="true" style={{ fontSize: `${fontPt}pt` }}>
          <p
            data-align={f.align}
            style={Object.fromEntries(
              previewStyle
                .split(";")
                .map((d) => d.split(":").map((x) => x.trim()))
                .filter(([k, v]) => k && v)
                .map(([k, v]) => [k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()), v]),
            )}
          >
            {SAMPLE}
          </p>
        </div>
        <p className="hint pp-where">{many ? `고른 문단 ${before.length}개에 바로 들어가요.` : "커서가 있는 문단에 바로 들어가요."}</p>

        <section className="pp-block">
          <h3>글줄 맞추기</h3>
          <div className="pp-chips">
            {ALIGNS.map((a) => (
              <button
                key={a.value}
                type="button"
                className={f.align === a.value ? "pp-chip on" : "pp-chip"}
                aria-pressed={f.align === a.value}
                title={a.label}
                onClick={() => set("align", a.value)}
              >
                <LinesIcon align={a.value} />
                {SHORT[a.value]}
              </button>
            ))}
          </div>
        </section>

        <section className="pp-block">
          <h3>첫 줄</h3>
          <div className="pp-cards">
            {(
              [
                ["normal", "그대로"],
                ["indent", "안으로 들이기"],
                ["hang", "밖으로 내기"],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                className={firstMode === mode ? "pp-card on" : "pp-card"}
                aria-pressed={firstMode === mode}
                onClick={() => setFirst(mode)}
              >
                <FirstLineIcon mode={mode} />
                <span>{label}</span>
              </button>
            ))}
          </div>
          {firstMode !== "normal" ? (
            <div className="pp-slider">
              <span className="pp-slider-label">얼마나</span>
              <input
                type="range"
                min={1}
                max={60}
                step={1}
                value={Math.min(60, firstSize)}
                aria-label="첫 줄을 들이거나 내는 크기"
                onChange={(e) => setFirst(firstMode, Number(e.target.value))}
              />
              <NumberChip value={firstSize} unit="pt" min={1} max={200} label="첫 줄 크기" onChange={(n) => setFirst(firstMode, n)} />
            </div>
          ) : null}
        </section>

        <section className="pp-block">
          <h3>줄 사이</h3>
          <div className="pp-chips">
            {SPACING.map((sp) => (
              <button
                key={sp.value}
                type="button"
                className={f.lineHeight === sp.value ? "pp-chip on" : "pp-chip"}
                aria-pressed={f.lineHeight === sp.value}
                onClick={() => set("lineHeight", sp.value)}
              >
                {sp.label}
              </button>
            ))}
            <NumberChip value={f.lineHeight} unit="%" min={80} max={400} label="줄 사이" onChange={(n) => set("lineHeight", n)} className="pp-chip-num" />
          </div>
        </section>

        <section className="pp-block">
          <h3>문단 앞뒤와 양옆</h3>
          {slider("spaceBefore", "문단 앞 띄우기", 40)}
          {slider("spaceAfter", "문단 뒤 띄우기", 40)}
          {slider("marginLeft", "왼쪽 비우기", 80)}
          {slider("marginRight", "오른쪽 비우기", 80)}
        </section>

        <label className="pp-switch">
          <span>
            <b>단어가 중간에 끊기지 않게</b>
            <small>줄 끝에서 낱말을 통째로 다음 줄로 넘겨요.</small>
          </span>
          <input
            type="checkbox"
            role="switch"
            checked={f.breakBy === "word"}
            onChange={(e) => set("breakBy", e.target.checked ? "word" : "char")}
          />
        </label>

        <div className="pp-actions">
          <button type="button" onClick={revert}>
            바꾸기 전으로
          </button>
          <button type="button" onClick={() => apply({ ...DEFAULT_FORMAT } as Full)}>
            기본값으로
          </button>
          <button type="button" className="primary" onClick={onClose}>
            다 했어요
          </button>
        </div>
      </div>
    </Sheet>
  );
}

function LinesIcon({ align }: { align: Align }) {
  // 짧은 줄 세 개로 맞춤을 보여 줘요.
  const w = [12, 12, 7];
  const x = (len: number) => (align === "center" ? (14 - len) / 2 + 1 : align === "right" ? 15 - len : 1);
  return (
    <svg width="16" height="12" viewBox="0 0 16 12" aria-hidden="true">
      {w.map((len, i) => {
        const full = align === "justify" || align === "distribute" || align === "divide";
        const last = i === 2;
        if (last && (align === "distribute" || align === "divide")) {
          return (
            <g key={i}>
              {(align === "distribute" ? [1, 6, 11] : [1, 9]).map((sx) => (
                <rect key={sx} x={sx} y={i * 4 + 1} width={align === "distribute" ? 3 : 5} height="1.6" rx="0.8" fill="currentColor" />
              ))}
            </g>
          );
        }
        const l = full && !last ? 14 : len;
        return <rect key={i} x={full ? 1 : x(l)} y={i * 4 + 1} width={l} height="1.6" rx="0.8" fill="currentColor" />;
      })}
    </svg>
  );
}

function FirstLineIcon({ mode }: { mode: "normal" | "indent" | "hang" }) {
  const first = mode === "indent" ? 6 : 1;
  const rest = mode === "hang" ? 6 : 1;
  return (
    <svg width="40" height="26" viewBox="0 0 40 26" aria-hidden="true">
      <rect x={first} y="3" width={38 - first} height="2.4" rx="1.2" fill="currentColor" />
      <rect x={rest} y="10" width={38 - rest} height="2.4" rx="1.2" fill="currentColor" opacity="0.55" />
      <rect x={rest} y="17" width={26 - rest} height="2.4" rx="1.2" fill="currentColor" opacity="0.55" />
    </svg>
  );
}
