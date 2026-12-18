"use client";

// 쓰기 화면(에디터). 한글처럼 창 전체를 쓰고, 가운데에 종이가 놓여요.
// 위: 돌아가기, 화 고르기, 저장 / 그 아래: 꾸미기 도구 / 맨 아래: 글자 수와 확대.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Color, TextStyle } from "@tiptap/extension-text-style";
import { Placeholder } from "@tiptap/extensions";
import {
  addChapter,
  chaptersOf,
  getAllItems,
  KIND_LABEL,
  saveItem,
  trashItem,
  updateNote,
  type Item,
  type Piece,
  type Work,
} from "@/lib/storage";
import { charsLabel, quoted, timeLabel } from "../components/format";
import { MoreMenu } from "../components/MoreMenu";
import { countChars, FONT_PT_MAX, FONT_PT_MIN, useSettings } from "../components/Settings";
import { ChapterPanel, NotePanel } from "./SidePanels";
import { Sheet } from "../components/MoreMenu";
import { ALIGNS, DEFAULT_FORMAT, ParagraphFormatExtension, type Align, type ParagraphFormat } from "./paragraphFormat";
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
  const [note, setNote] = useState("");
  const [workNote, setWorkNote] = useState("");
  const [text, setText] = useState("");
  const [rev, setRev] = useState(0); // 본문이 바뀔 때마다 1씩 올라가요(자동 저장 신호).
  const [unsaved, setUnsaved] = useState(false);
  const [savedAt, setSavedAt] = useState<number | "saving">(0);
  const dirty = useRef(false);
  const workNoteDirty = useRef(false);
  const loadedId = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const editor = useEditor(
    {
      immediatelyRender: false,
      extensions: [
        StarterKit.configure({ link: false, code: false, codeBlock: false, heading: { levels: [2, 3] } }),
        TextStyle,
        Color,
        ParagraphFormatExtension,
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
      setNote(item.note ?? "");
      setWorkNote(work?.note ?? "");
      workNoteDirty.current = false;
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
    // 작품 전체 메모를 먼저 저장하고 화를 저장해요(화를 저장할 때 작품도 같이 고쳐지니까 차례대로).
    if (data.work && workNoteDirty.current) {
      workNoteDirty.current = false;
      await updateNote(data.work.id, workNote);
    }
    const body = plainText(editor);
    const doc = editor.isEmpty ? "" : editor.getHTML();
    const next = { ...data.item, title, body, doc };
    if (note.trim()) next.note = note;
    else delete next.note;
    const saved = await saveItem(next);
    setData((d) =>
      d && d !== "missing" ? { ...d, item: saved, work: d.work ? { ...d.work, note: workNote.trim() ? workNote : undefined } : d.work } : d,
    );
    setSavedAt(saved.updatedAt);
    refresh();
  }, [editor, data, title, note, workNote, refresh]);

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
  }, [title, note, workNote, rev, settings.autosave]);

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

  // 화 목록에서 새 화를 더하고 바로 그 화를 열어요.
  const addAndOpen = async (partId: string) => {
    if (!data || data === "missing" || !data.work) return;
    if (manual && dirty.current && !window.confirm("저장하지 않은 글이 있어요. 저장하지 않고 새 화로 갈까요?")) return;
    if (!manual) await saveRef.current();
    dirty.current = false;
    const ch = await addChapter(data.work.id, partId);
    await refresh();
    say(`${quoted(ch.title, "을/를")} 더했어요.`);
    router.push(`/write/?id=${encodeURIComponent(ch.id)}`);
  };

  const markDirty = () => {
    dirty.current = true;
    setUnsaved(true);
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
  const attached = work
    ? all.filter((i): i is Piece => i.kind === "memo" && !i.trashedAt && i.attachedTo === work.id)
    : [];
  const showList = !!work && settings.sideList;
  const showNote = settings.sideNote;
  const noteCount = (note.trim() ? 1 : 0) + (work && workNote.trim() ? 1 : 0) + attached.length;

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
        {work ? (
          <button
            className={showList ? "small side-toggle on" : "small side-toggle"}
            aria-pressed={showList}
            onClick={() => update({ sideList: !settings.sideList })}
            title="화 목록 열고 닫기"
          >
            목록
          </button>
        ) : null}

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
          <button
            className={showNote ? "small side-toggle on" : "small side-toggle"}
            aria-pressed={showNote}
            onClick={() => update({ sideNote: !settings.sideNote })}
            title="메모 열고 닫기"
          >
            메모{noteCount ? <span className="side-badge">{noteCount}</span> : null}
          </button>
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

      <Toolbar editor={editor} fontPt={settings.fontPt} setFontPt={(n) => update({ fontPt: n })} />
      </div>

      <div className="ed-body">
      {showList && work ? (
        <ChapterPanel
          work={work}
          groups={groups}
          currentId={item.id}
          currentChars={settings.countSpaces ? withSpaces : noSpaces}
          countOf={(t) => countChars(t, settings.countSpaces)}
          onOpen={(cid) => go(`/write/?id=${encodeURIComponent(cid)}`)}
          onAdd={addAndOpen}
          onClose={() => update({ sideList: false })}
        />
      ) : null}
      <div className="desk">
        <article className="paper" style={{ fontSize: `${settings.fontPt}pt` }}>
          <input
            className="paper-title"
            value={title}
            placeholder={work ? "화 제목" : "제목"}
            aria-label="제목"
            onChange={(e) => {
              markDirty();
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
      {showNote ? (
        <NotePanel
          work={work}
          note={note}
          setNote={(v) => {
            markDirty();
            setNote(v);
          }}
          workNote={workNote}
          setWorkNote={(v) => {
            markDirty();
            workNoteDirty.current = true;
            setWorkNote(v);
          }}
          attached={attached}
          onOpen={(mid) => go(`/write/?id=${encodeURIComponent(mid)}`)}
          onClose={() => update({ sideNote: false })}
        />
      ) : null}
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

// 한글 도구 막대와 같은 모양의 정렬 아이콘(줄 네 개)
function AlignIcon({ align }: { align: Align }) {
  const rows: [number, number][] =
    align === "left"
      ? [[2, 14], [2, 10], [2, 14], [2, 9]]
      : align === "center"
        ? [[2, 14], [4, 12], [2, 14], [5, 11]]
        : align === "right"
          ? [[2, 14], [6, 14], [2, 14], [7, 14]]
          : [[2, 14], [2, 14], [2, 14], [2, 14]];
  const y = [3, 6.5, 10, 13.5];
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      {rows.map(([a, b], i) =>
        align === "distribute" && i === 3 ? (
          [2, 6, 10].map((x) => <line key={x} x1={x} x2={x + 2.5} y1={y[i]} y2={y[i]} stroke="currentColor" strokeWidth="1.4" />)
        ) : align === "divide" && i === 3 ? (
          [2, 9.5].map((x) => <line key={x} x1={x} x2={x + 4.5} y1={y[i]} y2={y[i]} stroke="currentColor" strokeWidth="1.4" />)
        ) : (
          <line key={i} x1={a} x2={b} y1={y[i]} y2={y[i]} stroke="currentColor" strokeWidth="1.4" />
        ),
      )}
    </svg>
  );
}

function IndentIcon({ hanging }: { hanging?: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <line x1={hanging ? 2 : 6} x2="14" y1="3" y2="3" stroke="currentColor" strokeWidth="1.4" />
      <line x1={hanging ? 6 : 2} x2="14" y1="6.5" y2="6.5" stroke="currentColor" strokeWidth="1.4" />
      <line x1={hanging ? 6 : 2} x2="14" y1="10" y2="10" stroke="currentColor" strokeWidth="1.4" />
      <line x1={hanging ? 6 : 2} x2="11" y1="13.5" y2="13.5" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

// 지금 커서가 있는 문단의 모양
function currentFormat(e: Editor): Partial<ParagraphFormat> {
  return (e.isActive("heading") ? e.getAttributes("heading") : e.getAttributes("paragraph")) as Partial<ParagraphFormat>;
}

// 꾸미기 도구: 되돌리기, 문단 종류, 굵게·기울임·밑줄·취소선, 글씨색, 정렬, 들여쓰기, 문단 모양, 인용, 장면 나누기, 글자 크기
function Toolbar({ editor, fontPt, setFontPt }: { editor: Editor | null; fontPt: number; setFontPt: (n: number) => void }) {
  const [dialog, setDialog] = useState(false);
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const f = e ? currentFormat(e) : {};
      return {
        bold: e?.isActive("bold") ?? false,
        italic: e?.isActive("italic") ?? false,
        underline: e?.isActive("underline") ?? false,
        strike: e?.isActive("strike") ?? false,
        quote: e?.isActive("blockquote") ?? false,
        level: e?.isActive("heading", { level: 2 }) ? "2" : e?.isActive("heading", { level: 3 }) ? "3" : "p",
        align: (f.align ?? "justify") as Align,
        firstLine: f.firstLine ?? 0,
        color: (e?.getAttributes("textStyle").color as string | undefined) ?? "",
        canUndo: e?.can().undo() ?? false,
        canRedo: e?.can().redo() ?? false,
      };
    },
  });
  const run = (fn: (e: Editor) => void) => () => {
    if (editor) fn(editor);
  };
  const ready = !!editor;

  // 한글처럼 Alt+T로 문단 모양 창을 열어요.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === "t") {
        e.preventDefault();
        setDialog(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="ed-tools" role="toolbar" aria-label="꾸미기">
      <Tool ready={ready} label="↶" title="되돌리기 (Ctrl+Z)" onClick={run((e) => e.chain().focus().undo().run())} disabled={!s?.canUndo} />
      <Tool ready={ready} label="↷" title="다시 하기 (Ctrl+Y)" onClick={run((e) => e.chain().focus().redo().run())} disabled={!s?.canRedo} />
      <span className="tool-sep" />
      <select
        className="tool-select"
        aria-label="문단 종류"
        title="문단 종류"
        disabled={!ready}
        value={s?.level ?? "p"}
        onChange={(ev) => {
          if (!editor) return;
          const v = ev.target.value;
          const c = editor.chain().focus();
          if (v === "p") c.setParagraph().run();
          else c.setHeading({ level: Number(v) as 2 | 3 }).run();
        }}
      >
        <option value="p">본문</option>
        <option value="2">소제목</option>
        <option value="3">작은 소제목</option>
      </select>
      <span className="tool-sep" />
      <Tool ready={ready} on={s?.bold} label={<b>가</b>} title="굵게 (Ctrl+B)" onClick={run((e) => e.chain().focus().toggleBold().run())} />
      <Tool ready={ready} on={s?.italic} label={<i>가</i>} title="기울임 (Ctrl+I)" onClick={run((e) => e.chain().focus().toggleItalic().run())} />
      <Tool ready={ready} on={s?.underline} label={<u>가</u>} title="밑줄 (Ctrl+U)" onClick={run((e) => e.chain().focus().toggleUnderline().run())} />
      <Tool ready={ready} on={s?.strike} label={<s>가</s>} title="취소선" onClick={run((e) => e.chain().focus().toggleStrike().run())} />
      <ColorPicker editor={editor} color={s?.color ?? ""} />
      <span className="tool-sep" />
      {ALIGNS.map((a) => (
        <Tool
          key={a.value}
          ready={ready}
          on={s?.align === a.value}
          label={<AlignIcon align={a.value} />}
          title={a.label}
          onClick={run((e) => e.chain().focus().setParagraphFormat({ align: a.value === "justify" ? null : a.value }).run())}
        />
      ))}
      <span className="tool-sep" />
      <Tool
        ready={ready}
        on={(s?.firstLine ?? 0) > 0}
        label={<IndentIcon />}
        title="첫 줄 들여쓰기"
        onClick={run((e) => e.chain().focus().setParagraphFormat({ firstLine: (s?.firstLine ?? 0) > 0 ? null : fontPt }).run())}
      />
      <Tool
        ready={ready}
        on={(s?.firstLine ?? 0) < 0}
        label={<IndentIcon hanging />}
        title="첫 줄 내어쓰기"
        onClick={run((e) => e.chain().focus().setParagraphFormat({ firstLine: (s?.firstLine ?? 0) < 0 ? null : -fontPt }).run())}
      />
      <Tool ready={ready} label="문단 모양" title="문단 모양 (Alt+T)" className="word" onClick={() => setDialog(true)} />
      <span className="tool-sep" />
      <Tool ready={ready} on={s?.quote} label="인용" title="인용 문단" className="word" onClick={run((e) => e.chain().focus().toggleBlockquote().run())} />
      <Tool ready={ready} label="장면 나누기" title="장면 나누기 (가운데 구분 표시)" className="word" onClick={run((e) => e.chain().focus().setHorizontalRule().run())} />
      <span className="tool-sep" />
      <span className="tool-size" aria-label="글자 크기">
        <Tool ready={ready} label="−" title="글자 작게" onClick={() => setFontPt(Math.max(FONT_PT_MIN, fontPt - 1))} disabled={fontPt <= FONT_PT_MIN} />
        <span className="tool-size-num" title="본문 글자 크기">
          {fontPt}pt
        </span>
        <Tool ready={ready} label="+" title="글자 크게" onClick={() => setFontPt(Math.min(FONT_PT_MAX, fontPt + 1))} disabled={fontPt >= FONT_PT_MAX} />
      </span>
      {dialog && editor && <ParagraphDialog editor={editor} onClose={() => setDialog(false)} />}
    </div>
  );
}

const PALETTE = [
  "#000000", "#444444", "#808080", "#b3b3b3",
  "#c0392b", "#e74c3c", "#e67e22", "#d4a017",
  "#27ae60", "#16a085", "#2980b9", "#1f3a93",
  "#8e44ad", "#c2185b", "#ff6f91", "#795548",
];
const RECENT_KEY = "geulseorap-recent-colors";

function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c)).slice(0, 8) : [];
  } catch {
    return [];
  }
}

// 글씨색: 기본색(밝게·어둡게에 맞춰 바뀜), 자주 쓰는 색, 최근에 쓴 색, 다른 색(아무 색이나)
function ColorPicker({ editor, color }: { editor: Editor | null; color: string }) {
  // 도구 막대는 옆으로 밀리는 칸이라, 색 창은 화면 기준(fixed)으로 띄워요.
  const [open, setOpen] = useState<{ top: number; left: number } | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [custom, setCustom] = useState("#c0392b");
  const wrap = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
    };
    const onScroll = () => setOpen(null);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onScroll);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onScroll);
    };
  }, [open]);

  const apply = (c: string | null) => {
    if (!editor) return;
    if (c) {
      editor.chain().focus().setColor(c).run();
      const next = [c, ...readRecent().filter((x) => x.toLowerCase() !== c.toLowerCase())].slice(0, 8);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // 저장이 막힌 브라우저면 이번만 써요.
      }
      setRecent(next);
    } else {
      editor.chain().focus().unsetColor().run();
    }
    setOpen(null);
  };

  return (
    <span className="menu-wrap" ref={wrap}>
      <button
        type="button"
        className="tool color-tool"
        title="글씨색"
        aria-label="글씨색"
        aria-expanded={!!open}
        disabled={!editor}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          setRecent(readRecent());
          const r = e.currentTarget.getBoundingClientRect();
          const width = 250;
          setOpen((v) => (v ? null : { top: r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)) }));
        }}
      >
        <span className="color-a">가</span>
        <span className="color-bar" style={color ? { background: color } : undefined} />
      </button>
      {open && (
        <span className="color-pop" role="dialog" aria-label="글씨색 고르기" style={{ top: open.top, left: open.left }}>
          <button type="button" className="color-default" onMouseDown={(e) => e.preventDefault()} onClick={() => apply(null)}>
            <span className="swatch default" /> 기본색 <span className="hint">밝게·어둡게에 맞춰 바뀌어요</span>
          </button>
          <span className="color-grid">
            {PALETTE.map((c) => (
              <button
                key={c}
                type="button"
                className={`swatch${color.toLowerCase() === c ? " on" : ""}`}
                style={{ background: c }}
                title={c}
                aria-label={`색 ${c}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => apply(c)}
              />
            ))}
          </span>
          {recent.length > 0 && (
            <>
              <span className="color-label">최근에 쓴 색</span>
              <span className="color-grid">
                {recent.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className="swatch"
                    style={{ background: c }}
                    title={c}
                    aria-label={`색 ${c}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => apply(c)}
                  />
                ))}
              </span>
            </>
          )}
          <span className="color-label">다른 색</span>
          <span className="color-custom">
            <input type="color" value={custom} aria-label="다른 색 고르기" onChange={(e) => setCustom(e.target.value)} />
            <input
              className="color-hex"
              value={custom}
              aria-label="색 코드"
              onChange={(e) => setCustom(e.target.value)}
              maxLength={7}
            />
            <button type="button" className="small primary" disabled={!/^#[0-9a-f]{6}$/i.test(custom)} onClick={() => apply(custom)}>
              쓰기
            </button>
          </span>
        </span>
      )}
    </span>
  );
}

// 한글의 "문단 모양" 창: 정렬 방식, 여백, 첫 줄, 간격, 줄 나눔 기준
function ParagraphDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const [f, setF] = useState(() => {
    const cur = currentFormat(editor);
    const out = { ...DEFAULT_FORMAT };
    for (const k of Object.keys(out) as (keyof ParagraphFormat)[]) {
      if (cur[k] != null) (out as Record<string, unknown>)[k] = cur[k];
    }
    return out;
  });
  const [first, setFirst] = useState<"normal" | "indent" | "hang">(f.firstLine > 0 ? "indent" : f.firstLine < 0 ? "hang" : "normal");
  const [firstPt, setFirstPt] = useState(Math.abs(f.firstLine) || 10);

  const numField = (key: "marginLeft" | "marginRight" | "spaceBefore" | "spaceAfter" | "lineHeight", unit: string, step = 1, min = 0, max = 200) => (
    <span className="unit-input">
      <input
        type="number"
        step={step}
        min={min}
        max={max}
        value={f[key]}
        onChange={(e) => setF({ ...f, [key]: Math.min(max, Math.max(min, Number(e.target.value) || 0)) })}
      />
      <span>{unit}</span>
    </span>
  );

  const submit = () => {
    const firstLine = first === "normal" ? 0 : first === "indent" ? firstPt : -firstPt;
    // 기본값과 같은 것은 비워 둬요(글이 가벼워져요).
    const clean = (k: keyof ParagraphFormat, v: unknown) => (v === DEFAULT_FORMAT[k] ? null : v);
    editor
      .chain()
      .focus()
      .setParagraphFormat({
        align: clean("align", f.align) as Align | null,
        marginLeft: clean("marginLeft", f.marginLeft) as number | null,
        marginRight: clean("marginRight", f.marginRight) as number | null,
        firstLine: clean("firstLine", firstLine) as number | null,
        lineHeight: clean("lineHeight", f.lineHeight) as number | null,
        spaceBefore: clean("spaceBefore", f.spaceBefore) as number | null,
        spaceAfter: clean("spaceAfter", f.spaceAfter) as number | null,
        breakBy: clean("breakBy", f.breakBy) as "char" | "word" | null,
      })
      .run();
    onClose();
  };

  return (
    <Sheet title="문단 모양" onClose={onClose}>
      <form
        className="para-form"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <fieldset>
          <legend>정렬 방식</legend>
          <span className="para-aligns">
            {ALIGNS.map((a) => (
              <button
                key={a.value}
                type="button"
                className={`tool${f.align === a.value ? " on" : ""}`}
                title={a.label}
                aria-label={a.label}
                aria-pressed={f.align === a.value}
                onClick={() => setF({ ...f, align: a.value })}
              >
                <AlignIcon align={a.value} />
              </button>
            ))}
          </span>
        </fieldset>

        <div className="para-cols">
          <fieldset>
            <legend>여백</legend>
            <label className="para-row">
              왼쪽 {numField("marginLeft", "pt", 1, 0, 200)}
            </label>
            <label className="para-row">
              오른쪽 {numField("marginRight", "pt", 1, 0, 200)}
            </label>
          </fieldset>
          <fieldset>
            <legend>첫 줄</legend>
            {(
              [
                ["normal", "보통"],
                ["indent", "들여쓰기"],
                ["hang", "내어쓰기"],
              ] as const
            ).map(([v, label]) => (
              <label key={v} className="para-radio">
                <input type="radio" name="first" checked={first === v} onChange={() => setFirst(v)} /> {label}
              </label>
            ))}
            <span className="unit-input">
              <input
                type="number"
                min={1}
                max={100}
                value={firstPt}
                disabled={first === "normal"}
                aria-label="첫 줄 들여쓰기·내어쓰기 크기"
                onChange={(e) => setFirstPt(Math.min(100, Math.max(1, Number(e.target.value) || 1)))}
              />
              <span>pt</span>
            </span>
          </fieldset>
        </div>

        <fieldset>
          <legend>간격</legend>
          <div className="para-cols">
            <label className="para-row">
              줄 간격 {numField("lineHeight", "%", 10, 80, 400)}
            </label>
            <label className="para-row">
              문단 위 {numField("spaceBefore", "pt", 1, 0, 100)}
            </label>
            <span />
            <label className="para-row">
              문단 아래 {numField("spaceAfter", "pt", 1, 0, 100)}
            </label>
          </div>
        </fieldset>

        <fieldset>
          <legend>줄 나눔 기준</legend>
          <label className="para-row">
            한글 단위
            <select value={f.breakBy} onChange={(e) => setF({ ...f, breakBy: e.target.value as "char" | "word" })}>
              <option value="char">글자</option>
              <option value="word">어절</option>
            </select>
          </label>
        </fieldset>

        <p className="hint">고른 문단(여러 문단을 고르면 모두)에 적용돼요. 기본값은 한글과 같아요: 양쪽 정렬, 줄 간격 160%, 한글은 글자 단위로 줄 나눔.</p>
        <div className="row">
          <button type="submit" className="primary">
            설정
          </button>
          <button type="button" onClick={onClose}>
            취소
          </button>
        </div>
      </form>
    </Sheet>
  );
}
