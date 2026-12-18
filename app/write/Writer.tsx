"use client";

// 쓰기 화면(에디터). 한글처럼 창 전체를 쓰고, 가운데에 종이가 놓여요.
// 위: 돌아가기, 화 고르기, 저장 / 그 아래: 꾸미기 도구 / 맨 아래: 글자 수와 확대.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import { Placeholder } from "@tiptap/extensions";
import { chaptersOf, getAllItems, KIND_LABEL, saveItem, trashItem, type Item, type Work } from "@/lib/storage";
import { charsLabel, timeLabel } from "../components/format";
import { MoreMenu } from "../components/MoreMenu";
import { useSettings } from "../components/Settings";
import { useStorage } from "../components/StorageContext";

const BACK_HREF: Record<string, string> = { short: "/short/", ssul: "/ssul/", memo: "/memo/", long: "/long/", chapter: "/long/" };
const BACK_LABEL: Record<string, string> = { short: "단편", ssul: "썰", memo: "메모장", long: "장편", chapter: "장편" };

type Loaded = { item: Item; work?: Work; all: Item[] };

const escapeHtml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// 꾸밈 없이 저장된 예전 글은 줄마다 문단으로 열어요.
export function textToHtml(text: string) {
  if (!text) return "";
  return text
    .split("\n")
    .map((line) => (line ? `<p>${escapeHtml(line)}</p>` : "<p></p>"))
    .join("");
}

function plainText(editor: Editor) {
  return editor.getText({ blockSeparator: "\n" });
}

export function Writer() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const { refresh, say } = useStorage();
  const { settings, update } = useSettings();
  const manual = settings.autosave === "off";
  const [data, setData] = useState<Loaded | null | "missing">(null);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [rev, setRev] = useState(0); // 본문이 바뀔 때마다 1씩 올라가요(자동 저장 신호).
  const [unsaved, setUnsaved] = useState(false);
  const [savedAt, setSavedAt] = useState<number | "saving">(0);
  const dirty = useRef(false);
  const loadedId = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const editor = useEditor(
    {
      immediatelyRender: false,
      extensions: [
        StarterKit.configure({ link: false, code: false, codeBlock: false, heading: false }),
        TextAlign.configure({ types: ["paragraph"] }),
        Placeholder.configure({
          placeholder: () => (manual ? "여기에 쓰고 저장 버튼이나 Ctrl+S로 저장해요." : "여기에 쓰면 이 브라우저에 자동으로 저장돼요."),
        }),
      ],
      editorProps: { attributes: { class: "paper-body", "aria-label": "본문", spellcheck: "false" } },
      onUpdate: ({ editor: e }) => {
        dirty.current = true;
        setUnsaved(true);
        setText(plainText(e));
        setRev((r) => r + 1);
      },
    },
    [],
  );

  // 글 불러오기. 작품을 열면 마지막으로 쓴 화를 열어요.
  useEffect(() => {
    let alive = true;
    loadedId.current = null;
    getAllItems().then((all) => {
      if (!alive) return;
      let item = all.find((i) => i.id === id);
      if (item?.kind === "long") {
        const work = item;
        const flat = chaptersOf(work, all).flatMap((g) => g.chapters);
        item = flat.find((c) => c.id === work.lastChapterId) ?? flat[0] ?? item;
      }
      if (!item) return setData("missing");
      const work = item.kind === "chapter" ? (all.find((i) => i.id === item.workId) as Work | undefined) : undefined;
      setData({ item, work, all });
      setTitle(item.title);
      setText(item.body);
      setUnsaved(false);
      setSavedAt(item.updatedAt);
      dirty.current = false;
    });
    return () => {
      alive = false;
    };
  }, [id]);

  // 에디터가 준비되고 글이 오면 본문을 넣어요.
  useEffect(() => {
    if (!editor || !data || data === "missing") return;
    if (loadedId.current === data.item.id) return;
    loadedId.current = data.item.id;
    // 불러온 글은 되돌리기 기록에 넣지 않아요(되돌리기로 글이 비지 않게).
    editor
      .chain()
      .setMeta("addToHistory", false)
      .setContent(data.item.doc ?? textToHtml(data.item.body), { emitUpdate: false })
      .focus("end")
      .run();
  }, [editor, data]);

  const save = useCallback(async () => {
    if (!editor || !data || data === "missing" || !dirty.current) return;
    dirty.current = false;
    setUnsaved(false);
    setSavedAt("saving");
    const body = plainText(editor);
    const doc = editor.isEmpty ? "" : editor.getHTML();
    const saved = await saveItem({ ...data.item, title, body, doc });
    setData((d) => (d && d !== "missing" ? { ...d, item: saved } : d));
    setSavedAt(saved.updatedAt);
    refresh();
  }, [editor, data, title, refresh]);

  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  // 쓰다가 멈추면(1.5초) 저장해요.
  useEffect(() => {
    if (!dirty.current || settings.autosave !== "pause") return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => saveRef.current(), 1500);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [title, rev, settings.autosave]);

  // 30초, 1분, 5분마다 저장해요.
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

  // 자동 저장이 켜져 있으면 떠날 때 남은 것을 저장하고,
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

  const go = async (href: string) => {
    if (manual && dirty.current && !window.confirm("저장하지 않은 글이 있어요. 저장하지 않고 나갈까요?")) return;
    if (!manual) await saveRef.current();
    dirty.current = false;
    router.push(href);
  };

  const throwAway = async (what: "item" | "work") => {
    if (!data || data === "missing") return;
    await saveRef.current();
    dirty.current = false;
    if (what === "work" && data.work) {
      await trashItem(data.work.id);
      say("작품을 휴지통으로 옮겼어요. 안의 화도 같이 옮겨졌고, 휴지통에서 되살릴 수 있어요.");
      await refresh();
      return router.push("/long/");
    }
    await trashItem(data.item.id);
    say("휴지통으로 옮겼어요. 휴지통에서 되살릴 수 있어요.");
    await refresh();
    router.push(data.work ? `/long/work/?id=${encodeURIComponent(data.work.id)}` : BACK_HREF[data.item.kind]);
  };

  if (data === null) return <main className="page"><p className="hint">글을 여는 중이에요.</p></main>;
  if (data === "missing") {
    return (
      <main className="page">
        <h1>글을 찾지 못했어요</h1>
        <p className="hint">이 브라우저에 없는 글이거나 휴지통에 있는 글이에요.</p>
        <Link href="/">홈으로</Link>
      </main>
    );
  }

  const { item, work, all } = data;
  const backHref = work ? `/long/work/?id=${encodeURIComponent(work.id)}` : BACK_HREF[item.kind];
  const groups = work ? chaptersOf(work, all) : [];
  const withSpaces = text.length;
  const noSpaces = text.replace(/\s/g, "").length;
  const sheets = Math.ceil(withSpaces / 200);

  return (
    <div className="editor" style={{ "--zoom": settings.zoom / 100 } as React.CSSProperties}>
      <div className="ed-head">
      <header className="ed-top">
        <Link
          href={backHref}
          className="ed-back"
          onClick={(e) => {
            e.preventDefault();
            go(backHref);
          }}
        >
          ← {work ? "작품" : BACK_LABEL[item.kind]}
        </Link>

        <div className="ed-where">
          <span className={`kind kind-${work ? "long" : item.kind}`}>{work ? "장편" : KIND_LABEL[item.kind]}</span>
          {work ? (
            <>
              <span className="ed-work" title={work.title}>
                {work.title || "제목 없는 작품"}
              </span>
              <select
                aria-label="다른 화 열기"
                value={item.id}
                onChange={(e) => go(`/write/?id=${encodeURIComponent(e.target.value)}`)}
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
            </>
          ) : null}
        </div>

        <div className="ed-save">
          <span className={unsaved ? "ed-state warn" : "ed-state"} aria-live="polite">
            {unsaved ? (
              manual ? "저장 안 됨" : "쓰는 중"
            ) : savedAt === "saving" ? (
              "저장 중"
            ) : (
              <>
                <span className="hide-phone">이 브라우저에 </span>저장됨
                <span className="hide-phone"> · {timeLabel(savedAt)}</span>
              </>
            )}
          </span>
          <button className="small primary" onClick={() => save()} disabled={!unsaved} title="Ctrl+S">
            저장
          </button>
          <MoreMenu
            items={[
              { label: work ? "이 화를 휴지통으로" : "휴지통으로 버리기", onClick: () => throwAway("item"), danger: true },
              { label: "작품 전체를 휴지통으로", onClick: () => throwAway("work"), danger: true, hidden: !work },
            ]}
          />
        </div>
      </header>

      <Toolbar editor={editor} fontSize={settings.fontSize} setFontSize={(n) => update({ fontSize: n })} />
      </div>

      <div className="desk">
        <article className="paper" style={{ fontSize: settings.fontSize }}>
          <input
            className="paper-title"
            value={title}
            placeholder={work ? "화 제목" : "제목"}
            aria-label="제목"
            onChange={(e) => {
              dirty.current = true;
              setUnsaved(true);
              setTitle(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                editor?.commands.focus("start");
              }
            }}
          />
          <EditorContent editor={editor} />
        </article>
      </div>

      <footer className="ed-bottom">
        <span className="ed-count">
          <b>{charsLabel(withSpaces)}</b>
          <span>공백 빼고 {charsLabel(noSpaces)}</span>
          <span className="hide-phone">200자 원고지 약 {sheets.toLocaleString("ko-KR")}매</span>
        </span>
        <span className="ed-zoom hide-phone">
          <button className="small icon-btn" aria-label="작게 보기" disabled={settings.zoom <= 80} onClick={() => update({ zoom: settings.zoom - 10 })}>
            −
          </button>
          <input
            type="range"
            min={80}
            max={150}
            step={10}
            value={settings.zoom}
            aria-label="화면 확대"
            onChange={(e) => update({ zoom: Number(e.target.value) })}
          />
          <button className="small icon-btn" aria-label="크게 보기" disabled={settings.zoom >= 150} onClick={() => update({ zoom: settings.zoom + 10 })}>
            +
          </button>
          <button className="small ed-zoom-num" title="100%로 되돌리기" onClick={() => update({ zoom: 100 })}>
            {settings.zoom}%
          </button>
        </span>
      </footer>
    </div>
  );
}

type ToolProps = {
  ready: boolean;
  on?: boolean;
  label: React.ReactNode;
  title: string;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
};

// 누를 때 글에서 커서가 빠지지 않게 mousedown을 막아요.
function Tool({ ready, on, label, title, onClick, disabled, className }: ToolProps) {
  return (
    <button
      type="button"
      className={`tool${on ? " on" : ""}${className ? ` ${className}` : ""}`}
      aria-pressed={on === undefined ? undefined : on}
      aria-label={title}
      title={title}
      disabled={disabled || !ready}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

// 꾸미기 도구: 되돌리기, 굵게·기울임·밑줄·취소선, 정렬, 장면 나누기, 글자 크기
function Toolbar({ editor, fontSize, setFontSize }: { editor: Editor | null; fontSize: number; setFontSize: (n: number) => void }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e?.isActive("bold") ?? false,
      italic: e?.isActive("italic") ?? false,
      underline: e?.isActive("underline") ?? false,
      strike: e?.isActive("strike") ?? false,
      left: e ? !e.isActive({ textAlign: "center" }) && !e.isActive({ textAlign: "right" }) : true,
      center: e?.isActive({ textAlign: "center" }) ?? false,
      right: e?.isActive({ textAlign: "right" }) ?? false,
      quote: e?.isActive("blockquote") ?? false,
      canUndo: e?.can().undo() ?? false,
      canRedo: e?.can().redo() ?? false,
    }),
  });
  const run = (fn: (e: Editor) => void) => () => {
    if (editor) fn(editor);
  };
  return (
    <div className="ed-tools" role="toolbar" aria-label="꾸미기">
      <Tool ready={!!editor} label="↶" title="되돌리기 (Ctrl+Z)" onClick={run((e) => e.chain().focus().undo().run())} disabled={!s?.canUndo} />
      <Tool ready={!!editor} label="↷" title="다시 하기 (Ctrl+Y)" onClick={run((e) => e.chain().focus().redo().run())} disabled={!s?.canRedo} />
      <span className="tool-sep" />
      <Tool ready={!!editor} on={s?.bold} label={<b>가</b>} title="굵게 (Ctrl+B)" onClick={run((e) => e.chain().focus().toggleBold().run())} />
      <Tool ready={!!editor} on={s?.italic} label={<i>가</i>} title="기울임 (Ctrl+I)" onClick={run((e) => e.chain().focus().toggleItalic().run())} />
      <Tool ready={!!editor} on={s?.underline} label={<u>가</u>} title="밑줄 (Ctrl+U)" onClick={run((e) => e.chain().focus().toggleUnderline().run())} />
      <Tool ready={!!editor} on={s?.strike} label={<s>가</s>} title="취소선" onClick={run((e) => e.chain().focus().toggleStrike().run())} />
      <span className="tool-sep" />
      <Tool ready={!!editor} on={s?.left} label="왼쪽" title="왼쪽 정렬" className="word" onClick={run((e) => e.chain().focus().setTextAlign("left").run())} />
      <Tool ready={!!editor} on={s?.center} label="가운데" title="가운데 정렬" className="word" onClick={run((e) => e.chain().focus().setTextAlign("center").run())} />
      <Tool ready={!!editor} on={s?.right} label="오른쪽" title="오른쪽 정렬" className="word" onClick={run((e) => e.chain().focus().setTextAlign("right").run())} />
      <span className="tool-sep" />
      <Tool ready={!!editor} on={s?.quote} label="인용" title="인용 문단" className="word" onClick={run((e) => e.chain().focus().toggleBlockquote().run())} />
      <Tool ready={!!editor} label="장면 나누기" title="장면 나누기 (가운데 구분 표시)" className="word" onClick={run((e) => e.chain().focus().setHorizontalRule().run())} />
      <span className="tool-sep" />
      <span className="tool-size" aria-label="글자 크기">
        <Tool ready={!!editor} label="−" title="글자 작게" onClick={() => setFontSize(Math.max(12, fontSize - 1))} disabled={fontSize <= 12} />
        <span className="tool-size-num" title="글자 크기">{fontSize}</span>
        <Tool ready={!!editor} label="+" title="글자 크게" onClick={() => setFontSize(Math.min(20, fontSize + 1))} disabled={fontSize >= 20} />
      </span>
    </div>
  );
}
