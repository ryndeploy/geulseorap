"use client";

// 지금은 간단한 쓰기 화면이에요. 5단계에서 한글처럼 넓은 에디터로 바뀌어요.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { chaptersOf, getAllItems, KIND_LABEL, saveItem, type Item, type Work } from "@/lib/storage";
import { charsLabel, timeLabel } from "../components/format";
import { useStorage } from "../components/StorageContext";

type Loaded = { item: Item; work?: Work; all: Item[] };

export function SimpleWriter() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const { refresh } = useStorage();
  const [data, setData] = useState<Loaded | null | "missing">(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [status, setStatus] = useState<string>("");
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let alive = true;
    getAllItems().then((all) => {
      if (!alive) return;
      let item = all.find((i) => i.id === id);
      // 작품을 열면 마지막으로 쓴 화를 열어요.
      if (item?.kind === "long") {
        const work = item;
        const flat = chaptersOf(work, all).flatMap((g) => g.chapters);
        item = flat.find((c) => c.id === work.lastChapterId) ?? flat[0] ?? item;
      }
      if (!item) return setData("missing");
      const work = item.kind === "chapter" ? (all.find((i) => i.id === item.workId) as Work | undefined) : undefined;
      setData({ item, work, all });
      setTitle(item.title);
      setBody(item.body);
      setStatus(`저장됨 · ${timeLabel(item.updatedAt)}`);
      dirty.current = false;
    });
    return () => {
      alive = false;
    };
  }, [id]);

  const save = useCallback(async () => {
    if (!data || data === "missing" || !dirty.current) return;
    dirty.current = false;
    setStatus("저장 중");
    const saved = await saveItem({ ...data.item, title, body });
    setData((d) => (d && d !== "missing" ? { ...d, item: saved } : d));
    setStatus(`이 브라우저에 저장됨 · ${timeLabel(saved.updatedAt)}`);
    refresh();
  }, [data, title, body, refresh]);

  // 쓰다가 1.5초 멈추면 저장해요.
  useEffect(() => {
    if (!dirty.current) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(save, 1500);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [title, body, save]);

  // 화면을 떠나거나 닫을 때 남은 것을 저장해요.
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);
  useEffect(() => {
    const onHide = () => saveRef.current();
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      saveRef.current();
    };
  }, []);

  if (data === null) return <main className="page"><p className="hint">글을 여는 중이에요.</p></main>;
  if (data === "missing") {
    return (
      <main className="page">
        <h1>글을 찾지 못했어요</h1>
        <p className="hint">이 브라우저에 없는 글이거나 지워진 글이에요.</p>
        <Link href="/">홈으로</Link>
      </main>
    );
  }

  const { item, work, all } = data;
  const groups = work ? chaptersOf(work, all) : [];

  return (
    <main className="page writer">
      <div className="writer-top">
        <Link href="/" className="small-link">
          ← 홈
        </Link>
        <span className="hint">{status}</span>
      </div>

      <div className="card-head">
        <span className={`kind kind-${work ? "long" : item.kind}`}>
          {work ? `장편 · ${work.title}` : KIND_LABEL[item.kind]}
        </span>
        <span className="badge">5단계에서 한글 같은 에디터로 바뀌어요</span>
      </div>

      {work && (
        <label className="chapter-pick">
          <span className="hint">화</span>
          <select
            value={item.id}
            onChange={async (e) => {
              await save();
              router.push(`/write/?id=${encodeURIComponent(e.target.value)}`);
            }}
          >
            {groups.map((g) => (
              <optgroup key={g.part.id} label={g.part.title}>
                {g.chapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title || "제목 없는 화"}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      )}

      <input
        className="title-input"
        value={title}
        placeholder={work ? "화 제목" : "제목"}
        aria-label="제목"
        onChange={(e) => {
          dirty.current = true;
          setTitle(e.target.value);
        }}
      />
      <textarea
        className="body-input"
        value={body}
        placeholder="여기에 쓰면 이 브라우저에 자동으로 저장돼요."
        aria-label="본문"
        onChange={(e) => {
          dirty.current = true;
          setBody(e.target.value);
        }}
      />
      <p className="hint">{charsLabel(body.length)}</p>
    </main>
  );
}
