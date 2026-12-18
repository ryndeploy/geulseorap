"use client";

// 버전 기록: 예전에 저장한 글을 지금 글이나 바로 전 기록과 비교하고, 원하면 되돌려요.
import { useEffect, useMemo, useState } from "react";
import { getVersions, type Version } from "@/lib/storage";
import { charsLabel, whenLabel } from "../components/format";
import { diffCount, diffText, type Para } from "./diff";

type Mode = "now" | "prev" | "only";

const MODES: { id: Mode; label: string }[] = [
  { id: "now", label: "지금 글과 비교" },
  { id: "prev", label: "바로 전 기록과 비교" },
  { id: "only", label: "이 기록만 보기" },
];

type Props = {
  itemId: string;
  current: string; // 지금 에디터에 있는 글(꾸밈 없는 글)
  openedAt: number;
  countOf: (text: string) => number;
  onClose: () => void;
  onRestore: (versionId: string) => Promise<void>;
  onCopy: (text: string) => void;
};

export function VersionPanel({ itemId, current, openedAt, countOf, onClose, onRestore, onCopy }: Props) {
  const [versions, setVersions] = useState<Version[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("now");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    getVersions(itemId).then((list) => {
      if (alive) setVersions(list);
    });
    return () => {
      alive = false;
    };
  }, [itemId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // 기록마다 바로 전 기록보다 몇 자 더하고 지웠는지.
  const badges = useMemo(() => {
    if (!versions) return new Map<string, { added: number; removed: number }>();
    return new Map(versions.map((v, i) => [v.id, diffCount(diffText(versions[i + 1]?.body ?? "", v.body))]));
  }, [versions]);

  const list = versions ?? [];
  const nowIndex = list.findIndex((v) => v.body === current);
  // 처음에는 지금 글과 다른 가장 최근 기록을 골라 둬요.
  const firstDiff = list.findIndex((v) => v.body !== current);
  const found = list.findIndex((v) => v.id === picked);
  const index = found >= 0 ? found : Math.max(0, firstDiff);
  const version = list[index];
  const older = list[index + 1];

  const paras = useMemo<Para[] | null>(() => {
    if (!version) return null;
    if (mode === "only") return version.body.split("\n").map((text) => ({ kind: "same", text }));
    if (mode === "prev") return diffText(older?.body ?? "", version.body);
    return diffText(version.body, current);
  }, [version, older, mode, current]);

  const count = paras && mode !== "only" ? diffCount(paras) : null;
  const same = !!paras && mode !== "only" && paras.every((p) => p.kind === "same");

  const pick = (id: string) => {
    setPicked(id);
    setConfirming(false);
  };

  const restore = async () => {
    if (!version) return;
    setBusy(true);
    try {
      await onRestore(version.id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="overlay vp-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vp-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="vp">
        <header className="vp-head">
          <div>
            <h2 id="vp-title">버전 기록</h2>
            <p className="hint">이 브라우저에 글마다 30개까지 남아요. 10분 안에 저장한 것은 하나로 묶여요.</p>
          </div>
          <button className="small icon-btn" aria-label="버전 기록 닫기" onClick={onClose}>
            ×
          </button>
        </header>

        {versions === null ? (
          <p className="hint vp-empty">기록을 불러오는 중이에요.</p>
        ) : versions.length === 0 ? (
          <p className="hint vp-empty">아직 남은 기록이 없어요. 글을 저장하면 여기에 쌓여요.</p>
        ) : (
          <div className="vp-body">
            <ol className="vp-list" aria-label="저장한 기록">
              {list.map((v, i) => {
                const b = badges.get(v.id);
                const isNow = i === nowIndex;
                return (
                  <li key={v.id}>
                    <button className={v.id === version?.id ? "vp-row on" : "vp-row"} onClick={() => pick(v.id)}>
                      <span className="vp-when">{whenLabel(v.savedAt, openedAt)}</span>
                      <span className="vp-meta">
                        {charsLabel(countOf(v.body))}
                        {b && (b.added || b.removed) ? (
                          <span className="vp-badge">
                            {b.added ? <span className="vp-add">+{b.added}</span> : null}
                            {b.removed ? <span className="vp-del">−{b.removed}</span> : null}
                          </span>
                        ) : null}
                      </span>
                      {v.label || isNow ? (
                        <span className="vp-chips">
                          {isNow ? <span className="vp-chip now">지금 글</span> : null}
                          {v.label ? <span className="vp-chip">{v.label}</span> : null}
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ol>

            <section className="vp-view" aria-label="기록 내용">
              <div className="vp-modes" role="tablist" aria-label="보는 방법">
                {MODES.map((m) => (
                  <button
                    key={m.id}
                    role="tab"
                    aria-selected={mode === m.id}
                    className={mode === m.id ? "on" : ""}
                    onClick={() => setMode(m.id)}
                    disabled={m.id === "prev" && !older}
                    title={m.id === "prev" && !older ? "이 기록이 맨 처음 기록이에요." : undefined}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <p className="vp-sum">
                {mode === "only"
                  ? `${whenLabel(version.savedAt, openedAt)}에 저장한 글이에요.`
                  : same
                    ? mode === "now"
                      ? "이 기록은 지금 글과 똑같아요."
                      : "바로 전 기록과 똑같아요."
                    : mode === "now"
                      ? "이 기록에서 지금 글까지 바뀐 곳이에요."
                      : "바로 전 기록에서 이 기록까지 바뀐 곳이에요."}
                {count && !same ? (
                  <span className="vp-badge">
                    {count.added ? <span className="vp-add">+{count.added}자</span> : null}
                    {count.removed ? <span className="vp-del">−{count.removed}자</span> : null}
                  </span>
                ) : null}
              </p>

              <div className="vp-text">{paras ? <DiffView key={`${version.id}-${mode}`} paras={paras} /> : null}</div>

              <footer className="vp-foot">
                {confirming ? (
                  <div className="vp-confirm">
                    <span>지금 글은 &quot;되돌리기 전 글&quot;로 기록에 남아요. 이 기록으로 되돌릴까요?</span>
                    <span className="vp-confirm-btns">
                      <button className="small" onClick={() => setConfirming(false)} disabled={busy}>
                        그만두기
                      </button>
                      <button className="small primary" onClick={restore} disabled={busy}>
                        {busy ? "되돌리는 중" : "되돌리기"}
                      </button>
                    </span>
                  </div>
                ) : (
                  <>
                    <button className="small" onClick={() => onCopy(version.body)}>
                      글 복사
                    </button>
                    <button
                      className="small primary"
                      onClick={() => setConfirming(true)}
                      disabled={version.body === current}
                      title={version.body === current ? "지금 글과 같은 기록이에요." : undefined}
                    >
                      이 기록으로 되돌리기
                    </button>
                  </>
                )}
              </footer>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

// 바뀌지 않은 문단이 길게 이어지면 접어 두고, 눌러서 펼칠 수 있어요.
function DiffView({ paras }: { paras: Para[] }) {
  const [open, setOpen] = useState<Set<number>>(new Set());
  const allSame = paras.every((p) => p.kind === "same");
  const blocks: ({ type: "para"; p: Para; key: number } | { type: "fold"; start: number; count: number })[] = [];
  let i = 0;
  while (i < paras.length) {
    if (paras[i].kind !== "same" || allSame) {
      blocks.push({ type: "para", p: paras[i], key: i });
      i++;
      continue;
    }
    let j = i;
    while (j < paras.length && paras[j].kind === "same") j++;
    const run = j - i;
    const keepHead = i > 0 ? 1 : 0;
    const keepTail = j < paras.length ? 1 : 0;
    if (run - keepHead - keepTail > 2 && !open.has(i)) {
      for (let k = i; k < i + keepHead; k++) blocks.push({ type: "para", p: paras[k], key: k });
      blocks.push({ type: "fold", start: i, count: run - keepHead - keepTail });
      for (let k = j - keepTail; k < j; k++) blocks.push({ type: "para", p: paras[k], key: k });
    } else {
      for (let k = i; k < j; k++) blocks.push({ type: "para", p: paras[k], key: k });
    }
    i = j;
  }

  return (
    <>
      {blocks.map((b) =>
        b.type === "fold" ? (
          <button key={`f${b.start}`} className="vp-fold" onClick={() => setOpen((s) => new Set(s).add(b.start))}>
            바뀌지 않은 문단 {b.count}개 펼치기
          </button>
        ) : (
          <ParaLine key={b.key} p={b.p} />
        ),
      )}
    </>
  );
}

function ParaLine({ p }: { p: Para }) {
  if (p.kind === "change") {
    return (
      <p className="vp-p change">
        {p.parts.map((op, i) =>
          op.type === "same" ? (
            <span key={i}>{op.value}</span>
          ) : op.type === "add" ? (
            <ins key={i}>{op.value}</ins>
          ) : (
            <del key={i}>{op.value}</del>
          ),
        )}
      </p>
    );
  }
  const text = p.text || "\u00a0";
  if (p.kind === "add") return <p className="vp-p add"><ins>{text}</ins></p>;
  if (p.kind === "del") return <p className="vp-p del"><del>{text}</del></p>;
  return <p className="vp-p">{text}</p>;
}
