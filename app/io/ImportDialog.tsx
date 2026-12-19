"use client";

// 불러오기 창: 파일 고르기 → 나누는 방법과 넣을 곳 고르기 → 넣기.
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getAllItems, StorageError, topItems, type PieceKind, type Work } from "@/lib/storage";
import { charsLabel, quoted } from "../components/format";
import { useStorage } from "../components/StorageContext";
import { ACCEPT, countHeadings, ImportError, importParts, readFileText, splitText, type SplitRule, type Target } from "./importFile";

type Props = { workId?: string; piece?: PieceKind; onClose: () => void };

type Dest = "newWork" | "work" | PieceKind;

const DEST_LABEL: Record<PieceKind, string> = { short: "단편", ssul: "썰", memo: "메모" };

export function ImportDialog({ workId, piece, onClose }: Props) {
  const router = useRouter();
  const { refresh, say } = useStorage();
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const [rule, setRule] = useState<SplitRule | null>(null);
  const [dest, setDest] = useState<Dest>(workId ? "work" : piece ?? "newWork");
  const [works, setWorks] = useState<Work[]>([]);
  const [pickWork, setPickWork] = useState(workId ?? "");
  const [newTitle, setNewTitle] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    getAllItems().then((all) => {
      if (!alive) return;
      setWorks(topItems(all).filter((i): i is Work => i.kind === "long"));
    });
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

  const open = async (f: File | undefined) => {
    if (!f) return;
    setError("");
    setReading(true);
    try {
      const text = await readFileText(f);
      if (!text.trim()) throw new ImportError("파일에 글자가 없어요.");
      setFile({ name: f.name.replace(/\.[^.]+$/, ""), text });
      setRule(null);
      setNewTitle(null);
    } catch (e) {
      setError(e instanceof ImportError ? e.message : "파일을 읽지 못했어요. 다른 파일로 해 보세요.");
    } finally {
      setReading(false);
    }
  };

  const headings = useMemo(() => (file ? countHeadings(file.text) : 0), [file]);
  const r: SplitRule = rule ?? (headings >= 2 ? "heading" : /\n\s*\n\s*\n\s*\n/.test(file?.text ?? "") ? "blank" : "none");
  // 첫 화 제목 앞에 한 줄만 있으면 작품 제목으로 보고, 화에서는 빼요.
  const { parts, lead } = useMemo(() => {
    const all = file ? splitText(file.text, r, file.name) : [];
    const first = all[0];
    const lines = first?.body.split("\n").filter((l) => l.trim()) ?? [];
    if (r === "heading" && all.length > 1 && first.title === "앞부분" && lines.length === 1 && lines[0].trim().length <= 40) {
      return { parts: all.slice(1), lead: lines[0].trim() };
    }
    return { parts: all, lead: "" };
  }, [file, r]);
  const chars = file ? file.text.replace(/\n/g, "").length : 0;
  const workChoice = pickWork || works[0]?.id || "";

  const put = async () => {
    if (!file) return;
    const target: Target =
      dest === "newWork"
        ? { kind: "newWork", title: (newTitle ?? (lead || file.name)).trim() || "제목 없는 작품" }
        : dest === "work"
          ? { kind: "work", workId: workChoice }
          : { kind: "piece", piece: dest };
    if (target.kind === "work" && !target.workId) return setError("붙일 작품을 골라 주세요.");
    setBusy(true);
    try {
      const done = await importParts(parts, target);
      await refresh();
      say(done.message);
      onClose();
      router.push(done.href);
    } catch (e) {
      setError(e instanceof StorageError || e instanceof ImportError ? e.message : "넣지 못했어요. 다시 해 주세요.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bd-overlay" role="dialog" aria-modal="true" aria-label="불러오기">
      <div className="bd-box io-box">
        <header className="bd-head">
          <strong>불러오기</strong>
          <span className="bd-desc">파일은 이 브라우저 안에서만 읽어요. 어디로도 보내지 않아요.</span>
          <span className="bd-grow" />
          <button type="button" className="small" onClick={onClose}>
            닫기
          </button>
        </header>
        <div className="io-body">
          {!file ? (
            <section className="io-sec">
              <div
                className={`io-drop${drag ? " on" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDrag(true);
                }}
                onDragLeave={() => setDrag(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDrag(false);
                  open(e.dataTransfer.files[0]);
                }}
              >
                <b>{reading ? "파일을 읽는 중이에요" : "파일을 여기로 끌어다 놓거나"}</b>
                <button type="button" className="primary" disabled={reading} onClick={() => input.current?.click()}>
                  파일 고르기
                </button>
                <span className="hint">텍스트(.txt), 워드(.docx), 한글(.hwpx) 파일을 읽을 수 있어요. 글자만 가져오고 꾸밈은 가져오지 않아요.</span>
                <input ref={input} type="file" accept={ACCEPT} hidden onChange={(e) => open(e.target.files?.[0] ?? undefined)} />
              </div>
              <p className="hint io-note">한글(.hwp) 파일은 한글에서 .hwpx나 .docx로 저장한 뒤 올려 주세요. 글서랍 전체를 옮길 때는 설정의 &quot;백업 불러오기&quot;를 쓰세요.</p>
              {error && <p className="io-error">{error}</p>}
            </section>
          ) : (
            <>
              <section className="io-sec">
                <h3>
                  {file.name} <span className="hint">{charsLabel(chars)}</span>
                </h3>
                <div className="io-opt">
                  <span>나누는 방법</span>
                  <div className="io-chips" role="radiogroup" aria-label="나누는 방법">
                    <Chip on={r === "heading"} onClick={() => setRule("heading")} label={`"1화" 같은 제목으로${headings ? ` (${headings}개)` : ""}`} />
                    <Chip on={r === "blank"} onClick={() => setRule("blank")} label="빈 줄 세 개로" />
                    <Chip on={r === "none"} onClick={() => setRule("none")} label="나누지 않기" />
                  </div>
                </div>
                {lead && <p className="hint io-note">맨 앞 줄 {quoted(lead, "은/는")} 작품 제목으로 쓸게요.</p>}
                <ol className="io-parts">
                  {parts.slice(0, 60).map((p, i) => (
                    <li key={i}>
                      <span className="io-part-title">{p.title || "제목 없음"}</span>
                      <span className="hint">{charsLabel(p.body.replace(/\n/g, "").length)}</span>
                    </li>
                  ))}
                  {parts.length > 60 && <li className="hint">외 {parts.length - 60}개</li>}
                </ol>
              </section>
              <section className="io-sec">
                <h3>어디에 넣을까요</h3>
                <div className="io-chips" role="radiogroup" aria-label="넣을 곳">
                  <Chip on={dest === "newWork"} onClick={() => setDest("newWork")} label="새 장편으로" />
                  <Chip on={dest === "work"} disabled={works.length === 0} onClick={() => setDest("work")} label="있는 작품 뒤에" />
                  {(["short", "ssul", "memo"] as PieceKind[]).map((k) => (
                    <Chip key={k} on={dest === k} onClick={() => setDest(k)} label={`${DEST_LABEL[k]}${parts.length > 1 ? ` ${parts.length}개로` : "으로"}`} />
                  ))}
                </div>
                {dest === "newWork" && (
                  <label className="bd-field io-field">
                    <span>작품 제목</span>
                    <input value={newTitle ?? (lead || file.name)} onChange={(e) => setNewTitle(e.target.value)} />
                  </label>
                )}
                {dest === "work" && works.length > 0 && (
                  <label className="bd-field io-field">
                    <span>붙일 작품 (마지막 부 맨 뒤에 붙어요)</span>
                    <select value={workChoice} onChange={(e) => setPickWork(e.target.value)}>
                      {works.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.title || "제목 없는 작품"}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {error && <p className="io-error">{error}</p>}
              </section>
            </>
          )}
        </div>
        <footer className="bd-foot">
          {file && (
            <button
              type="button"
              className="small"
              onClick={() => {
                setFile(null);
                setError("");
              }}
            >
              다른 파일 고르기
            </button>
          )}
          <span className="bd-grow" />
          <button type="button" onClick={onClose}>
            닫기
          </button>
          {file && (
            <button type="button" className="primary" disabled={busy || parts.length === 0} onClick={put}>
              {busy ? "넣는 중" : parts.length > 1 ? `${parts.length}개 넣기` : "넣기"}
            </button>
          )}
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
