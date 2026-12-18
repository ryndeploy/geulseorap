"use client";

// 지금은 간단한 쓰기 화면이에요. 5단계에서 한글처럼 넓은 에디터로 바뀌어요.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { chaptersOf, getAllItems, KIND_LABEL, saveItem, trashItem, type Item, type Work } from "@/lib/storage";
import { charsLabel, timeLabel } from "../components/format";
import { countChars, useSettings } from "../components/Settings";
import { useStorage } from "../components/StorageContext";

const BACK_HREF: Record<string, string> = { short: "/short/", ssul: "/ssul/", memo: "/memo/", long: "/long/", chapter: "/long/" };
const BACK_LABEL: Record<string, string> = { short: "단편", ssul: "썰", memo: "메모장", long: "장편", chapter: "장편" };

type Loaded = { item: Item; work?: Work; all: Item[] };

export function SimpleWriter() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const { refresh, say } = useStorage();
  const { settings } = useSettings();
  const manual = settings.autosave === "off";
  const [menuOpen, setMenuOpen] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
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
    setUnsaved(false);
    setStatus("저장 중");
    const saved = await saveItem({ ...data.item, title, body });
    setData((d) => (d && d !== "missing" ? { ...d, item: saved } : d));
    setStatus(`이 브라우저에 저장됨 · ${timeLabel(saved.updatedAt)}`);
    refresh();
  }, [data, title, body, refresh]);

  // 자동 저장: 설정에 따라 멈추면 바로(1.5초), 30초·1분·5분마다, 또는 끄기.
  useEffect(() => {
    if (!dirty.current || settings.autosave !== "pause") return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(save, 1500);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [title, body, save, settings.autosave]);

  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  useEffect(() => {
    if (settings.autosave === "pause" || settings.autosave === "off") return;
    const t = setInterval(() => saveRef.current(), Number(settings.autosave) * 1000);
    return () => clearInterval(t);
  }, [settings.autosave]);

  // Ctrl+S (맥은 Cmd+S)로 바로 저장해요.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // 자동 저장이 켜져 있으면 화면을 떠날 때 남은 것을 저장하고,
  // 꺼져 있으면 저장하지 않은 글이 있을 때 브라우저가 한 번 물어봐요.
  const manualRef = useRef(manual);
  useEffect(() => {
    manualRef.current = manual;
  }, [manual]);
  useEffect(() => {
    const onHide = () => {
      if (!manualRef.current) saveRef.current();
    };
    const onBefore = (e: BeforeUnloadEvent) => {
      if (manualRef.current && dirty.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("pagehide", onHide);
    window.addEventListener("beforeunload", onBefore);
    return () => {
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("beforeunload", onBefore);
      if (!manualRef.current) saveRef.current();
    };
  }, []);

  const leave = (href: string) => (e: React.MouseEvent) => {
    if (manual && dirty.current && !window.confirm("저장하지 않은 글이 있어요. 저장하지 않고 나갈까요?")) {
      e.preventDefault();
      return;
    }
    if (href) {
      e.preventDefault();
      router.push(href);
    }
  };

  const throwAway = async () => {
    if (!data || data === "missing") return;
    setMenuOpen(false);
    await saveRef.current();
    dirty.current = false;
    await trashItem(data.item.id);
    await refresh();
    say("휴지통으로 옮겼어요. 휴지통에서 되살릴 수 있어요.");
    router.push(data.work ? `/long/work/?id=${encodeURIComponent(data.work.id)}` : "/");
  };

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
  const backHref = work ? `/long/work/?id=${encodeURIComponent(work.id)}` : BACK_HREF[item.kind];
  const groups = work ? chaptersOf(work, all) : [];

  return (
    <main className="page writer">
      <div className="writer-top">
        <Link href={backHref} className="small-link" onClick={leave(backHref)}>
          {work ? "← 작품" : `← ${BACK_LABEL[item.kind]}`}
        </Link>
        <span className="writer-tools">
          <span className="hint">{unsaved ? "저장 안 됨" : status}</span>
          <button className="small" onClick={() => save()} disabled={!unsaved} title="Ctrl+S">
            저장
          </button>
          <span className="menu-wrap">
            <button
              className="small"
              aria-label="더 보기"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
            >
              …
            </button>
            {menuOpen && (
              <span className="menu" role="menu">
                <button role="menuitem" onClick={throwAway}>
                  {work ? "이 화를 휴지통으로" : "휴지통으로 버리기"}
                </button>
                {work && (
                  <button
                    role="menuitem"
                    onClick={async () => {
                      setMenuOpen(false);
                      await saveRef.current();
                      dirty.current = false;
                      await trashItem(work.id);
                      await refresh();
                      say("작품을 휴지통으로 옮겼어요. 안의 화도 같이 옮겨졌고, 휴지통에서 되살릴 수 있어요.");
                      router.push("/");
                    }}
                  >
                    작품 전체를 휴지통으로
                  </button>
                )}
              </span>
            )}
          </span>
        </span>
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
              if (manual && dirty.current && !window.confirm("저장하지 않은 글이 있어요. 저장하지 않고 다른 화로 갈까요?")) return;
              if (!manual) await save();
              dirty.current = false;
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
          setUnsaved(true);
          setTitle(e.target.value);
        }}
      />
      <textarea
        className="body-input"
        value={body}
        placeholder={manual ? "여기에 쓰고 저장 버튼이나 Ctrl+S로 저장해요." : "여기에 쓰면 이 브라우저에 자동으로 저장돼요."}
        aria-label="본문"
        style={{ fontSize: `${settings.fontPt}pt` }}
        onChange={(e) => {
          dirty.current = true;
          setUnsaved(true);
          setBody(e.target.value);
        }}
      />
      <p className="hint">
        {charsLabel(countChars(body, settings.countSpaces))}
        {settings.countSpaces ? "" : " (띄어쓰기 빼고)"}
      </p>
    </main>
  );
}
