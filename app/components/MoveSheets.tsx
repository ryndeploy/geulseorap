"use client";

// 목록에서 쓰는 창들: 태그 고치기, 장편의 화로 옮기기, 메모를 작품에 붙이기.
import { useState } from "react";
import {
  attachMemo,
  cleanTags,
  pieceToChapter,
  StorageError,
  topItems,
  updateDetails,
  type Item,
  type Piece,
  type Work,
} from "@/lib/storage";
import { quoted } from "./format";
import { Sheet } from "./MoreMenu";
import { useStorage } from "./StorageContext";

function worksOf(items: Item[]): Work[] {
  return topItems(items).filter((i): i is Work => i.kind === "long");
}

export function TagSheet({ piece, onClose }: { piece: Piece; onClose: () => void }) {
  const { items, refresh, say } = useStorage();
  const [text, setText] = useState(piece.tags.join(", "));
  const used = Array.from(
    new Set(topItems(items).flatMap((i) => ("tags" in i && i.kind === piece.kind ? i.tags : []))),
  ).filter((t) => !cleanTags(text.split(",")).includes(t));

  const save = async () => {
    await updateDetails(piece.id, { tags: text.split(",") });
    await refresh();
    say("태그를 바꿨어요.");
    onClose();
  };

  return (
    <Sheet title="태그 고치기" onClose={onClose}>
      <p className="hint">쉼표(,)로 나눠 적어요. 예: 로맨스, 학원물, 완결</p>
      <input
        className="text-input"
        value={text}
        autoFocus
        aria-label="태그"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && save()}
      />
      {used.length > 0 && (
        <div className="chips">
          {used.slice(0, 12).map((t) => (
            <button
              key={t}
              className="chip"
              onClick={() => setText((v) => cleanTags([...v.split(","), t]).join(", "))}
            >
              + {t}
            </button>
          ))}
        </div>
      )}
      <div className="row">
        <button className="primary" onClick={save}>
          저장
        </button>
        <button onClick={onClose}>그만두기</button>
      </div>
    </Sheet>
  );
}

export function ToChapterSheet({ piece, onClose, onDone }: { piece: Piece; onClose: () => void; onDone: (workId: string) => void }) {
  const { items, refresh, say } = useStorage();
  const works = worksOf(items);
  const [workId, setWorkId] = useState<string>(works[0]?.id ?? "");
  const work = works.find((w) => w.id === workId);
  const [partId, setPartId] = useState<string>("");
  const part = work?.parts.find((p) => p.id === partId) ?? work?.parts[work.parts.length - 1];

  const go = async () => {
    try {
      const id = await pieceToChapter(piece.id, workId || undefined, part?.id);
      await refresh();
      say(workId ? `${quoted(work?.title)} ${part?.title} 맨 뒤 화로 옮겼어요.` : `${quoted(piece.title)} 작품을 새로 만들어 1화로 넣었어요.`);
      onDone(id);
    } catch (e) {
      say(e instanceof StorageError ? e.message : "옮기지 못했어요.");
    }
  };

  return (
    <Sheet title="장편의 화로 옮기기" onClose={onClose}>
      <p className="hint">
        &ldquo;{piece.title}&rdquo;을 장편의 한 화로 옮겨요. 글과 버전 기록은 그대로 따라가고, 태그는 빠져요.
      </p>
      <label className="field">
        <span>어느 작품으로</span>
        <select value={workId} onChange={(e) => { setWorkId(e.target.value); setPartId(""); }}>
          {works.map((w) => (
            <option key={w.id} value={w.id}>
              {w.title}
            </option>
          ))}
          <option value="">새 작품 만들기 (이 글 이름으로)</option>
        </select>
      </label>
      {work && work.parts.length > 1 && (
        <label className="field">
          <span>어느 부로</span>
          <select value={part?.id} onChange={(e) => setPartId(e.target.value)}>
            {work.parts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="row">
        <button className="primary" onClick={go}>
          옮기기
        </button>
        <button onClick={onClose}>그만두기</button>
      </div>
    </Sheet>
  );
}

export function AttachSheet({ memo, onClose }: { memo: Piece; onClose: () => void }) {
  const { items, refresh, say } = useStorage();
  const works = worksOf(items);
  const [workId, setWorkId] = useState(memo.attachedTo && works.some((w) => w.id === memo.attachedTo) ? memo.attachedTo : "");

  const save = async () => {
    await attachMemo(memo.id, workId || undefined);
    await refresh();
    const w = works.find((x) => x.id === workId);
    say(w ? `${quoted(w.title)}에 붙였어요. 작품 화면에서도 보여요.` : "작품에서 뗐어요.");
    onClose();
  };

  return (
    <Sheet title="작품에 붙이기" onClose={onClose}>
      <p className="hint">붙여 두면 그 작품 화면 아래 &ldquo;붙인 메모&rdquo;에 같이 보여요.</p>
      {works.length === 0 ? (
        <p className="hint">아직 장편 작품이 없어요. 장편을 먼저 만들어 주세요.</p>
      ) : (
        <label className="field">
          <span>작품</span>
          <select value={workId} onChange={(e) => setWorkId(e.target.value)}>
            <option value="">붙이지 않기</option>
            {works.map((w) => (
              <option key={w.id} value={w.id}>
                {w.title}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="row">
        <button className="primary" onClick={save} disabled={works.length === 0}>
          저장
        </button>
        <button onClick={onClose}>그만두기</button>
      </div>
    </Sheet>
  );
}
