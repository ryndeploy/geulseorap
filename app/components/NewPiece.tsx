"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createPiece, createWork, KIND_LABEL, type PieceKind } from "@/lib/storage";
import { useStorage } from "./StorageContext";

type NewKind = "long" | PieceKind;

const HINT: Record<NewKind, string> = {
  long: "1부와 빈 1화가 같이 만들어져요.",
  short: "한 편으로 끝나는 글이에요.",
  ssul: "짧은 썰이나 아이디어를 적어 두는 곳이에요.",
  memo: "설정, 자료, 할 일 같은 것을 적어 두는 곳이에요.",
};

// 새 글 만들기 버튼 네 개와 제목 묻는 창.
export function NewPiece({ only }: { only?: NewKind }) {
  const router = useRouter();
  const { refresh } = useStorage();
  const [kind, setKind] = useState<NewKind | null>(null);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);

  const kinds: NewKind[] = only ? [only] : ["long", "short", "ssul", "memo"];

  const create = async () => {
    if (!kind || busy) return;
    setBusy(true);
    const openId =
      kind === "long" ? (await createWork(title)).chapter.id : (await createPiece(kind, title)).id;
    await refresh();
    router.push(`/write/?id=${encodeURIComponent(openId)}`);
  };

  return (
    <>
      <div className="new-buttons">
        {kinds.map((k) => (
          <button
            key={k}
            className={k === "long" || only ? "primary" : ""}
            onClick={() => {
              setKind(k);
              setTitle("");
            }}
          >
            + 새 {KIND_LABEL[k]}
          </button>
        ))}
      </div>
      {kind && (
        <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="new-title">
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
                만들고 쓰기
              </button>
              <button type="button" onClick={() => setKind(null)}>
                그만두기
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
