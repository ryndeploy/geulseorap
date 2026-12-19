"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  addChapter,
  addPart,
  attachMemo,
  chaptersOf,
  deletePart,
  moveChapter,
  movePart,
  renamePart,
  StorageError,
  topItems,
  trashItem,
  updateDetails,
  type Chapter,
  type Piece,
  type Work,
} from "@/lib/storage";
import { charsLabel, josa, quoted, whenLabel } from "../../components/format";
import { MoreMenu, Sheet } from "../../components/MoreMenu";
import { countChars, useSettings } from "../../components/Settings";
import { useStorage } from "../../components/StorageContext";
import { useNow } from "../../components/useNow";
import { ExportDialog } from "../../io/ExportDialog";
import { ImportDialog } from "../../io/ImportDialog";

// 이름이나 소개처럼 칸을 벗어날 때 저장하는 입력칸
function BlurInput({
  value,
  onSave,
  className,
  label,
  multiline,
  placeholder,
}: {
  value: string;
  onSave: (v: string) => void;
  className?: string;
  label: string;
  multiline?: boolean;
  placeholder?: string;
}) {
  const [v, setV] = useState(value);
  const [base, setBase] = useState(value);
  if (base !== value) {
    setBase(value);
    setV(value);
  }
  const commit = () => {
    if (v !== value) onSave(v);
  };
  return multiline ? (
    <textarea
      className={className}
      aria-label={label}
      value={v}
      placeholder={placeholder}
      onChange={(e) => setV(e.target.value)}
      onBlur={commit}
    />
  ) : (
    <input
      className={className}
      aria-label={label}
      value={v}
      placeholder={placeholder}
      onChange={(e) => setV(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
    />
  );
}

export function WorkView() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const { items, loaded, refresh, say } = useStorage();
  const { settings } = useSettings();
  const now = useNow();
  const [moving, setMoving] = useState<Chapter | null>(null);
  const [attachOpen, setAttachOpen] = useState(false);
  const [io, setIo] = useState<"export" | "import" | null>(null);

  const work = items.find((i): i is Work => i.id === id && i.kind === "long");

  if (!loaded) return <main className="page"><p className="hint">작품을 여는 중이에요.</p></main>;
  if (!work || work.trashedAt) {
    return (
      <main className="page">
        <h1>작품을 찾지 못했어요</h1>
        <p className="hint">
          {work?.trashedAt ? "이 작품은 휴지통에 있어요. 휴지통에서 되살릴 수 있어요." : "이 브라우저에 없는 작품이거나 지워진 작품이에요."}
        </p>
        <div className="row">
          <Link href="/long/">장편 목록으로</Link>
          {work?.trashedAt && <Link href="/trash/">휴지통 열기</Link>}
        </div>
      </main>
    );
  }

  const groups = chaptersOf(work, items);
  const flat = groups.flatMap((g) => g.chapters);
  const last = flat.find((c) => c.id === work.lastChapterId) ?? flat[flat.length - 1];
  const chars = flat.reduce((n, c) => n + countChars(c.body, settings.countSpaces), 0);
  const memos = topItems(items).filter((i): i is Piece => i.kind === "memo");
  const attached = memos.filter((m) => m.attachedTo === work.id);
  const free = memos.filter((m) => m.attachedTo !== work.id);

  const run = async (fn: () => Promise<unknown>, done?: string) => {
    try {
      await fn();
      await refresh();
      if (done) say(done);
    } catch (e) {
      say(e instanceof StorageError ? e.message : "하지 못했어요. 다시 해 주세요.");
    }
  };

  // 부 안에서 위아래로. 맨 위에서 위로 가면 앞 부의 맨 뒤로, 맨 아래에서 아래로 가면 다음 부의 맨 앞으로 가요.
  const step = (pi: number, ci: number, dir: -1 | 1) => {
    const g = groups[pi];
    const c = g.chapters[ci];
    const realIndex = (cid: string) => g.part.chapterIds.indexOf(cid);
    if (dir === -1 && ci > 0) return run(() => moveChapter(work.id, c.id, g.part.id, realIndex(g.chapters[ci - 1].id)));
    if (dir === 1 && ci < g.chapters.length - 1)
      return run(() => moveChapter(work.id, c.id, g.part.id, realIndex(g.chapters[ci + 1].id)));
    if (dir === -1 && pi > 0) {
      const prev = groups[pi - 1].part;
      return run(() => moveChapter(work.id, c.id, prev.id, prev.chapterIds.length), `${prev.title} 맨 뒤로 옮겼어요.`);
    }
    if (dir === 1 && pi < groups.length - 1) {
      const next = groups[pi + 1].part;
      return run(() => moveChapter(work.id, c.id, next.id, 0), `${next.title} 맨 앞으로 옮겼어요.`);
    }
  };

  // 화 번호는 작품 전체에서 이어서 매겨요.
  const starts = groups.map((_, i) => groups.slice(0, i).reduce((n, g) => n + g.chapters.length, 0));

  return (
    <main className="page page-wide">
      {io === "export" && <ExportDialog itemId={work.id} fontPt={settings.fontPt} onClose={() => setIo(null)} say={say} />}
      {io === "import" && <ImportDialog workId={work.id} onClose={() => setIo(null)} />}
      <div className="writer-top">
        <Link href="/long/" className="small-link">
          ← 장편
        </Link>
        <span className="writer-tools">
          {last && (
            <Link href={`/write/?id=${encodeURIComponent(last.id)}`} className="button primary">
              이어 쓰기
            </Link>
          )}
          <button className="small hide-narrow" onClick={() => setIo("export")}>
            내보내기
          </button>
          <MoreMenu
            items={[
              { label: "내보내기", onClick: () => setIo("export") },
              { label: "파일 불러와서 뒤에 붙이기", onClick: () => setIo("import") },
              {
                label: "작품 전체를 휴지통으로",
                danger: true,
                onClick: () =>
                  run(async () => {
                    await trashItem(work.id);
                    router.push("/long/");
                  }, `${quoted(work.title, "을/를", "제목 없는 작품")} 휴지통으로 옮겼어요. 안의 화도 같이 옮겨졌고, 휴지통에서 되살릴 수 있어요.`),
              },
            ]}
          />
        </span>
      </div>

      <section className="card work-head">
        <span className="kind kind-long">장편</span>
        <BlurInput
          className="title-input"
          label="작품 이름"
          value={work.title}
          onSave={(v) => run(() => updateDetails(work.id, { title: v }), "작품 이름을 바꿨어요.")}
        />
        <BlurInput
          className="intro-input"
          label="작품 소개"
          multiline
          placeholder="작품 소개나 한 줄 줄거리를 적어 두세요. 칸 밖을 누르면 저장돼요."
          value={work.body}
          onSave={(v) => run(() => updateDetails(work.id, { body: v }), "작품 소개를 저장했어요.")}
        />
        <span className="work-stats">
          부 {work.parts.length}개 · 화 {flat.length}개 · {charsLabel(chars)} · {now ? whenLabel(work.updatedAt, now) : ""}
        </span>
      </section>

      <div className="work-grid">
        <div className="parts">
          {groups.map((g, pi) => (
            <section key={g.part.id} className="card part-card">
              <div className="part-head">
                <BlurInput
                  className="part-title"
                  label="부 이름"
                  value={g.part.title}
                  onSave={(v) => run(() => renamePart(work.id, g.part.id, v))}
                />
                <span className="hint">화 {g.chapters.length}개</span>
                <MoreMenu
                  label="부 메뉴"
                  items={[
                    { label: "부를 위로", onClick: () => run(() => movePart(work.id, g.part.id, pi - 1)), hidden: pi === 0 },
                    {
                      label: "부를 아래로",
                      onClick: () => run(() => movePart(work.id, g.part.id, pi + 1)),
                      hidden: pi === groups.length - 1,
                    },
                    {
                      label: "이 부 지우기",
                      danger: true,
                      onClick: () => run(() => deletePart(work.id, g.part.id), `${josa(g.part.title, "을/를")} 지웠어요.`),
                    },
                  ]}
                />
              </div>
              {g.chapters.length === 0 ? (
                <p className="hint">아직 화가 없어요.</p>
              ) : (
                <ol className="chapters">
                  {g.chapters.map((c, ci) => {
                    const number = starts[pi] + ci + 1;
                    const first = pi === 0 && ci === 0;
                    const lastOne = pi === groups.length - 1 && ci === g.chapters.length - 1;
                    return (
                      <li key={c.id} className={c.id === work.lastChapterId ? "chapter-row on" : "chapter-row"}>
                        <span className="chapter-no">{number}</span>
                        <Link href={`/write/?id=${encodeURIComponent(c.id)}`} className="chapter-main">
                          <span className="recent-title">{c.title || "제목 없는 화"}</span>
                          <span className="recent-where">
                            {charsLabel(countChars(c.body, settings.countSpaces))}
                            {now ? ` · ${whenLabel(c.updatedAt, now)}` : ""}
                            {c.id === work.lastChapterId ? " · 마지막으로 쓴 화" : ""}
                          </span>
                        </Link>
                        <span className="chapter-tools">
                          <button className="small icon-btn" aria-label="위로" disabled={first} onClick={() => step(pi, ci, -1)}>
                            ↑
                          </button>
                          <button className="small icon-btn" aria-label="아래로" disabled={lastOne} onClick={() => step(pi, ci, 1)}>
                            ↓
                          </button>
                          <MoreMenu
                            label="화 메뉴"
                            items={[
                              { label: "다른 부로 옮기기", onClick: () => setMoving(c), hidden: groups.length < 2 },
                              {
                                label: "이 화를 휴지통으로",
                                danger: true,
                                onClick: () =>
                                  run(
                                    () => trashItem(c.id),
                                    `${quoted(c.title, "을/를")} 휴지통으로 옮겼어요. 되살리면 이 자리로 돌아와요.`,
                                  ),
                              },
                            ]}
                          />
                        </span>
                      </li>
                    );
                  })}
                </ol>
              )}
              <button
                className="text add-line"
                onClick={() =>
                  run(async () => {
                    const ch = await addChapter(work.id, g.part.id);
                    say(`${g.part.title}에 ${quoted(ch.title, "을/를")} 더했어요.`);
                  })
                }
              >
                + 화 더하기
              </button>
            </section>
          ))}
          <button onClick={() => run(async () => say(`${quoted((await addPart(work.id)).title, "을/를")} 더했어요.`))}>+ 부 더하기</button>
          <p className="hint">↑ ↓ 버튼으로 화 순서를 바꿔요. 부의 맨 위나 맨 아래에서 누르면 옆 부로 넘어가요.</p>
        </div>

        <aside className="card memo-side">
          <div className="card-head">
            <h2>붙인 메모</h2>
            <button className="small" onClick={() => setAttachOpen(true)}>
              + 메모 붙이기
            </button>
          </div>
          {attached.length === 0 ? (
            <p className="hint">등장인물, 설정, 자료 메모를 붙여 두면 여기서 바로 열 수 있어요.</p>
          ) : (
            <ul className="recent">
              {attached.map((m) => (
                <li key={m.id} className="memo-row">
                  <Link href={`/write/?id=${encodeURIComponent(m.id)}`} className="recent-main">
                    <span className="recent-title">{m.title}</span>
                    <span className="recent-where">{m.body.trim().split("\n")[0] || "비어 있어요"}</span>
                  </Link>
                  <button className="small" onClick={() => run(() => attachMemo(m.id), `${quoted(m.title, "을/를")} 뗐어요.`)}>
                    떼기
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>

      {moving && (
        <Sheet title="다른 부로 옮기기" onClose={() => setMoving(null)}>
          <p className="hint">&ldquo;{moving.title}&rdquo;을 고른 부의 맨 뒤로 옮겨요.</p>
          <div className="kind-choices one-col">
            {work.parts
              .filter((p) => !p.chapterIds.includes(moving.id))
              .map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setMoving(null);
                    run(() => moveChapter(work.id, moving.id, p.id, p.chapterIds.length), `${p.title}로 옮겼어요.`);
                  }}
                >
                  <strong>{p.title}</strong>
                </button>
              ))}
          </div>
          <button className="text" onClick={() => setMoving(null)}>
            그만두기
          </button>
        </Sheet>
      )}

      {attachOpen && (
        <Sheet title="메모 붙이기" onClose={() => setAttachOpen(false)}>
          {free.length === 0 ? (
            <p className="hint">붙일 메모가 없어요. 메모장에서 메모를 먼저 만들어 주세요.</p>
          ) : (
            <div className="kind-choices one-col">
              {free.map((m) => (
                <button
                  key={m.id}
                  onClick={() => {
                    setAttachOpen(false);
                    run(() => attachMemo(m.id, work.id), `${quoted(m.title, "을/를")} 붙였어요.`);
                  }}
                >
                  <strong>{m.title}</strong>
                  <span className="hint">{m.body.trim().split("\n")[0] || "비어 있어요"}</span>
                </button>
              ))}
            </div>
          )}
          <button className="text" onClick={() => setAttachOpen(false)}>
            그만두기
          </button>
        </Sheet>
      )}
    </main>
  );
}
