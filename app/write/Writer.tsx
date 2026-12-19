"use client";

// 쓰기 화면(에디터). 한글처럼 창 전체를 쓰고, 가운데에 종이가 놓여요.
// 위: 돌아가기, 화 고르기, 저장 / 그 아래: 꾸미기 도구 / 맨 아래: 글자 수와 확대.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState, type ChainedCommands, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Color, FontFamily, FontSize, TextStyle } from "@tiptap/extension-text-style";
import { Focus, Placeholder } from "@tiptap/extensions";
import {
  addChapter,
  chaptersOf,
  getAllItems,
  KIND_LABEL,
  restoreVersion,
  saveItem,
  trashItem,
  updateNote,
  type Item,
  type Piece,
  type Work,
} from "@/lib/storage";
import { charsLabel, quoted, timeLabel } from "../components/format";
import { MoreMenu } from "../components/MoreMenu";
import { countChars, useSettings } from "../components/Settings";
import { ChapterPanel, NotePanel } from "./SidePanels";
import { ALIGNS, ParagraphFormatExtension, type Align, type ParagraphFormat } from "./paragraphFormat";
import { ParagraphPanel } from "./ParagraphPanel";
import { NumberChip } from "./NumberChip";
import { FONTS, findFont } from "./fonts";
import { useStorage } from "../components/StorageContext";
import { VersionPanel } from "./VersionPanel";
import { PreviewPanel } from "./PreviewPanel";
import { FocusBar } from "./FocusBar";
import { textToHtml } from "./html";
import { ExportDialog } from "../io/ExportDialog";
import { SB_EDIT_EVENT, SpecialBlock } from "./specialBlock";
import { BlockDialog, type BlockStart } from "./BlockDialog";
import { isKind, normalize, type BlockData, type Kind } from "./blocks";

const BACK_HREF: Record<string, string> = { short: "/short/", ssul: "/ssul/", memo: "/memo/", long: "/long/", chapter: "/long/" };
const BACK_LABEL: Record<string, string> = { short: "단편", ssul: "썰", memo: "메모장", long: "장편", chapter: "장편" };

type Loaded = { item: Item; work?: Work; all: Item[] };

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
  const [historyAt, setHistoryAt] = useState<number | null>(null); // 버전 기록을 연 때(열려 있지 않으면 null)
  const [preview, setPreview] = useState<string | null>(null); // 미리보기로 보는 글(닫혀 있으면 null)
  const [focus, setFocus] = useState<{ at: number; base: number } | null>(null); // 집중 모드를 켠 때와 그때 글자 수
  const wasFull = useRef(false);
  const [block, setBlock] = useState<BlockStart | null>(null); // 특수 블록 창(닫혀 있으면 null)
  const [exporting, setExporting] = useState(false);

  const editor = useEditor(
    {
      immediatelyRender: false,
      extensions: [
        StarterKit.configure({ link: false, code: false, codeBlock: false, heading: { levels: [2, 3] } }),
        TextStyle,
        Color,
        FontFamily,
        FontSize,
        ParagraphFormatExtension,
        Focus.configure({ className: "has-focus", mode: "shallowest" }),
        SpecialBlock,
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

  // 집중 모드 끄기. 전체 화면이었다면 같이 빠져나와요.
  const exitFocus = useCallback(() => {
    setFocus(null);
    wasFull.current = false;
    if (typeof document !== "undefined" && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }, []);
  const closePreview = useCallback(() => setPreview(null), []);
  const closeBlock = useCallback(() => setBlock(null), []);

  // 블록의 "고치기"를 누르면 그 블록 내용을 창에 띄워요.
  useEffect(() => {
    const onEdit = (e: Event) => {
      const pos = (e as CustomEvent<number>).detail;
      const node = typeof pos === "number" ? editor?.state.doc.nodeAt(pos) : null;
      if (!node || node.type.name !== "specialBlock" || !isKind(node.attrs.kind)) return;
      setBlock({ kind: node.attrs.kind, data: normalize(node.attrs.data), pos });
    };
    document.addEventListener(SB_EDIT_EVENT, onEdit);
    return () => document.removeEventListener(SB_EDIT_EVENT, onEdit);
  }, [editor]);

  const insertBlock = (kind: Kind, d: BlockData) => {
    editor?.chain().focus().insertSpecialBlock(kind, d).run();
    setBlock(null);
  };
  const updateBlock = (pos: number, kind: Kind, d: BlockData) => {
    editor
      ?.chain()
      .focus()
      .command(({ tr }) => {
        const node = tr.doc.nodeAt(pos);
        if (!node || node.type.name !== "specialBlock") return false;
        tr.setNodeMarkup(pos, undefined, { kind, data: d });
        return true;
      })
      .run();
    setBlock(null);
  };
  const deleteBlock = (pos: number) => {
    editor
      ?.chain()
      .focus()
      .command(({ tr }) => {
        const node = tr.doc.nodeAt(pos);
        if (!node || node.type.name !== "specialBlock") return false;
        tr.delete(pos, pos + node.nodeSize);
        return true;
      })
      .run();
    setBlock(null);
    say("블록을 지웠어요. 되돌리기(Ctrl+Z)로 다시 살릴 수 있어요.");
  };

  // 집중 모드에서는 Esc로 나가요. 브라우저 전체 화면을 Esc로 끈 경우에도 같이 나가요.
  const focusOn = focus !== null;
  useEffect(() => {
    if (!focusOn) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) exitFocus();
    };
    const onFull = () => {
      if (document.fullscreenElement) wasFull.current = true;
      else if (wasFull.current) exitFocus();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFull);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFull);
    };
  }, [focusOn, exitFocus]);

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

  // 버전 기록을 열기 전에 지금 글을 저장해 둬요(자동 저장이 꺼져 있어도 비교는 에디터 글로 해요).
  const openHistory = async () => {
    if (!manual) await saveRef.current();
    setHistoryAt(Date.now());
  };
  const closeHistory = useCallback(() => setHistoryAt(null), []);

  // 예전 기록으로 되돌려요. 저장하지 않은 글이 있으면 먼저 저장해서 "되돌리기 전 글"로 남게 해요.
  const restore = async (versionId: string) => {
    if (!data || data === "missing") return;
    await saveRef.current();
    const next = await restoreVersion(data.item.id, versionId);
    dirty.current = false;
    loadedId.current = null;
    setData((d) => (d && d !== "missing" ? { ...d, item: next } : d));
    setText(next.body);
    setUnsaved(false);
    setSavedAt(next.updatedAt);
    setHistoryAt(null);
    await refresh();
    say("예전 기록으로 되돌렸어요. 되돌리기 전 글도 기록에 남아 있어요.");
  };

  const copyText = async (t: string) => {
    try {
      await navigator.clipboard.writeText(t);
      say("글을 복사했어요.");
    } catch {
      say("복사하지 못했어요. 브라우저가 막았을 수 있어요.");
    }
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
  // 좁은 화면에서는 두 칸이 겹치니 하나를 열면 다른 하나는 닫아요.
  const toggleSide = (key: "sideList" | "sideNote") => {
    const other = key === "sideList" ? "sideNote" : "sideList";
    const narrow = typeof window !== "undefined" && window.matchMedia("(max-width: 1100px)").matches;
    // 좁은 화면에서 다른 칸이 위를 덮고 있으면, 누른 칸을 앞으로 꺼내요.
    if (narrow && (!settings[key] || settings[other])) update({ [key]: true, [other]: false });
    else update({ [key]: !settings[key] });
  };
  const showNote = settings.sideNote;
  const noteCount = (note.trim() ? 1 : 0) + (work && workNote.trim() ? 1 : 0) + attached.length;
  const countNow = settings.countSpaces ? withSpaces : noSpaces;
  const openPreview = () => setPreview(editor && !editor.isEmpty ? editor.getHTML() : "");
  const enterFocus = () => {
    setFocus({ at: Date.now(), base: countNow });
    document.documentElement.requestFullscreen?.().then(() => { wasFull.current = true; }).catch(() => {});
    editor?.commands.focus();
  };
  const saveLabel = unsaved ? (manual ? "저장 안 됨" : "쓰는 중") : savedAt === "saving" ? "저장 중" : "저장됨";

  return (
    <div
      className={`editor${focus ? " focus" : ""}${focus && settings.focusDim ? " dim" : ""}`}
      style={{ "--zoom": settings.zoom / 100 } as React.CSSProperties}
    >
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
            onClick={() => toggleSide("sideList")}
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
          <button className="small hide-narrow" onClick={openPreview} title="읽는 사람 눈으로 보기">
            미리보기
          </button>
          <button className="small hide-narrow" onClick={enterFocus} title="도구를 숨기고 글만 보기">
            집중
          </button>
          <button className="small hide-narrow" onClick={() => setExporting(true)} title="워드, PDF, 텍스트 파일로 받기">
            내보내기
          </button>
          <button
            className={showNote ? "small side-toggle on" : "small side-toggle"}
            aria-pressed={showNote}
            onClick={() => toggleSide("sideNote")}
            title="메모 열고 닫기"
          >
            메모{noteCount ? <span className="side-badge">{noteCount}</span> : null}
          </button>
          <button
            className={unsaved ? "ed-state ed-state-btn warn" : "ed-state ed-state-btn"}
            aria-live="polite"
            onClick={openHistory}
            title="버전 기록 보기"
          >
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
          </button>
          <button className="small primary" onClick={() => save()} disabled={!unsaved} title="Ctrl+S">
            저장
          </button>
          <MoreMenu
            items={[
              { label: "미리보기", onClick: openPreview },
              { label: "집중 모드", onClick: enterFocus },
              { label: "특수 블록 넣기", onClick: () => setBlock({}) },
              { label: "내보내기", onClick: () => setExporting(true) },
              { label: "버전 기록 보기", onClick: openHistory },
              { label: work ? "이 화를 휴지통으로" : "휴지통으로 버리기", onClick: () => throwAway("item"), danger: true },
              { label: "작품 전체를 휴지통으로", onClick: () => throwAway("work"), danger: true, hidden: !work },
            ]}
          />
        </div>
      </header>

      <Toolbar editor={editor} fontPt={settings.fontPt} onBlock={() => setBlock({})} />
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

      {preview !== null ? (
        <PreviewPanel title={title} html={preview} chars={countNow} onClose={closePreview} say={say} />
      ) : null}
      {exporting ? (
        <ExportDialog
          itemId={item.id}
          fontPt={settings.fontPt}
          onClose={() => setExporting(false)}
          say={say}
          current={{ id: item.id, title, html: editor && !editor.isEmpty ? editor.getHTML() : "", note }}
        />
      ) : null}
      {block ? <BlockDialog start={block} onInsert={insertBlock} onUpdate={updateBlock} onDelete={deleteBlock} onClose={closeBlock} /> : null}
      {focus ? (
        <FocusBar
          written={Math.max(0, countNow - focus.base)}
          goal={settings.focusGoal}
          setGoal={(n) => update({ focusGoal: n })}
          startedAt={focus.at}
          saveLabel={saveLabel}
          dim={settings.focusDim}
          setDim={(v) => update({ focusDim: v })}
          onExit={exitFocus}
        />
      ) : null}
      {historyAt !== null ? (
        <VersionPanel
          itemId={item.id}
          current={text}
          openedAt={historyAt}
          countOf={(t) => countChars(t, settings.countSpaces)}
          onClose={closeHistory}
          onRestore={restore}
          onCopy={copyText}
        />
      ) : null}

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

const SIZE_MIN = 4;
const SIZE_MAX = 96;

// 글자를 골랐으면 고른 곳에, 안 골랐으면 커서가 있는 문단 전체에 적용해요.
function onTextOrParagraph(editor: Editor, fn: (c: ChainedCommands) => ChainedCommands) {
  const { empty, $from } = editor.state.selection;
  let c = editor.chain().focus();
  if (empty && $from.parent.isTextblock && $from.parent.content.size > 0) {
    const pos = $from.pos;
    c = fn(c.setTextSelection({ from: $from.start(), to: $from.end() })).setTextSelection(pos);
  } else {
    c = fn(c);
  }
  c.run();
}

// 꾸미기 도구: 되돌리기, 문단 종류, 글꼴, 글자 크기, 굵게·기울임·밑줄·취소선, 글씨색, 정렬, 들여쓰기, 문단 꾸미기, 인용, 장면 나누기
function Toolbar({ editor, fontPt, onBlock }: { editor: Editor | null; fontPt: number; onBlock: () => void }) {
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
        font: findFont(e?.getAttributes("textStyle").fontFamily as string | undefined)?.value ?? "",
        size: parseFloat((e?.getAttributes("textStyle").fontSize as string | undefined) ?? "") || 0,
        canUndo: e?.can().undo() ?? false,
        canRedo: e?.can().redo() ?? false,
      };
    },
  });
  const run = (fn: (e: Editor) => void) => () => {
    if (editor) fn(editor);
  };
  const ready = !!editor;

  // 커서 자리의 글자 크기. 따로 정하지 않았으면 문단 종류에 맞는 기본 크기예요.
  const baseSize = s?.level === "2" ? Math.round(fontPt * 1.3) : s?.level === "3" ? Math.round(fontPt * 1.1) : fontPt;
  const size = s?.size || baseSize;
  const setSize = (n: number) => {
    if (!editor) return;
    const v = Math.min(SIZE_MAX, Math.max(SIZE_MIN, n));
    onTextOrParagraph(editor, (c) => (v === baseSize ? c.unsetFontSize() : c.setFontSize(`${v}pt`)));
  };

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
      <select
        className="tool-select tool-font"
        aria-label="글꼴"
        title="글꼴 (글자를 고르지 않으면 문단 전체)"
        disabled={!ready}
        value={s?.font ?? ""}
        style={s?.font ? { fontFamily: s.font } : undefined}
        onChange={(ev) => {
          if (!editor) return;
          const v = ev.target.value;
          onTextOrParagraph(editor, (c) => (v ? c.setFontFamily(v) : c.unsetFontFamily()));
        }}
      >
        <option value="">기본 글꼴</option>
        <optgroup label="어느 컴퓨터에서나 보여요">
          {FONTS.filter((f) => f.web).map((f) => (
            <option key={f.value} value={f.value} style={{ fontFamily: f.value }}>
              {f.label}
            </option>
          ))}
        </optgroup>
        <optgroup label="이 컴퓨터에 있을 때만 보여요">
          {FONTS.filter((f) => !f.web).map((f) => (
            <option key={f.value} value={f.value} style={{ fontFamily: f.value }}>
              {f.label}
            </option>
          ))}
        </optgroup>
      </select>
      <span className="tool-size" aria-label="글자 크기">
        <Tool ready={ready} label="−" title="글자 작게" onClick={() => setSize(size - 1)} disabled={size <= SIZE_MIN} />
        <NumberChip value={size} unit="pt" min={SIZE_MIN} max={SIZE_MAX} label="글자 크기" onChange={setSize} disabled={!ready} className="tool-size-num" />
        <Tool ready={ready} label="+" title="글자 크게" onClick={() => setSize(size + 1)} disabled={size >= SIZE_MAX} />
      </span>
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
      <Tool ready={ready} label="문단 꾸미기" title="문단 꾸미기: 줄 맞추기, 첫 줄, 줄 사이, 앞뒤 간격" className="word" onClick={() => setDialog(true)} />
      <span className="tool-sep" />
      <Tool ready={ready} on={s?.quote} label="인용" title="인용 문단" className="word" onClick={run((e) => e.chain().focus().toggleBlockquote().run())} />
      <Tool ready={ready} label="장면 나누기" title="장면 나누기 (가운데 구분 표시)" className="word" onClick={run((e) => e.chain().focus().setHorizontalRule().run())} />
      <span className="tool-sep" />
      <Tool ready={ready} label="+ 특수 블록" title="특수 블록 넣기: 댓글창, 메신저, 문자, 뉴스, 상태창 같은 화면" className="word tool-accent" onClick={onBlock} />
      {dialog && editor && <ParagraphPanel editor={editor} fontPt={fontPt} onClose={() => setDialog(false)} />}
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

