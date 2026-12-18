"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useState } from "react";
import { createPiece, createWork, KIND_LABEL, type PieceKind } from "@/lib/storage";
import { useStorage } from "./StorageContext";

export type NewKind = "long" | PieceKind;
const KINDS: NewKind[] = ["long", "short", "ssul", "memo"];

const HINT: Record<NewKind, string> = {
  long: "작품 안에 부와 화를 나눠 써요. 1부와 빈 1화가 같이 만들어져요.",
  short: "한 편으로 끝나는 글이에요.",
  ssul: "짧은 썰이나 아이디어를 적어 두는 곳이에요.",
  memo: "설정, 자료, 할 일 같은 것을 적어 두는 곳이에요.",
};

const Ctx = createContext<((kind?: NewKind) => void) | null>(null);

// 새 글 만들기 창. 어디서든 openNew()로 열어요. 종류를 안 주면 종류부터 골라요.
// 컴퓨터에서는 가운데 창, 폰에서는 아래에서 올라오는 창이에요.
export function NewPieceProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { refresh } = useStorage();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<NewKind | null>(null);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);

  const openNew = useCallback((k?: NewKind) => {
    setKind(k ?? null);
    setTitle("");
    setOpen(true);
  }, []);

  const close = () => {
    setOpen(false);
    setKind(null);
  };

  const create = async () => {
    if (!kind || busy) return;
    setBusy(true);
    try {
      const openId =
        kind === "long" ? (await createWork(title)).chapter.id : (await createPiece(kind, title)).id;
      await refresh();
      close();
      router.push(`/write/?id=${encodeURIComponent(openId)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Ctx.Provider value={openNew}>
      {children}
      {open && (
        <div
          className="overlay sheet-on-phone"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-title"
          onClick={(e) => e.target === e.currentTarget && close()}
        >
          {!kind ? (
            <div className="dialog">
              <h2 id="new-title">무엇을 쓸까요?</h2>
              <div className="kind-choices">
                {KINDS.map((k) => (
                  <button key={k} onClick={() => setKind(k)}>
                    <strong>{KIND_LABEL[k]}</strong>
                    <span className="hint">{HINT[k]}</span>
                  </button>
                ))}
              </div>
              <button className="text" onClick={close}>
                그만두기
              </button>
            </div>
          ) : (
            <form
              className="dialog"
              onSubmit={(e) => {
                e.preventDefault();
                create();
              }}
            >
              <h2 id="new-title">새 {KIND_LABEL[kind]}</h2>
              <p className="hint">{HINT[kind]}</p>
              <input
                className="text-input"
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={kind === "long" ? "작품 제목" : "제목"}
                aria-label="제목"
              />
              <p className="hint">제목은 나중에 바꿔도 돼요. 비워 두면 &ldquo;제목 없음&rdquo;으로 만들어요.</p>
              <div className="row">
                <button className="primary" type="submit" disabled={busy}>
                  쓰기
                </button>
                <button type="button" onClick={close}>
                  그만두기
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </Ctx.Provider>
  );
}

export function useNewPiece() {
  const v = useContext(Ctx);
  if (!v) throw new Error("NewPieceProvider 안에서만 쓸 수 있어요.");
  return v;
}

// 홈의 "새로 만들기" 버튼 네 개
export function NewButtons() {
  const openNew = useNewPiece();
  return (
    <div className="new-buttons">
      {KINDS.map((k) => (
        <button key={k} className={k === "long" ? "primary" : ""} onClick={() => openNew(k)}>
          + 새 {KIND_LABEL[k]}
        </button>
      ))}
    </div>
  );
}
