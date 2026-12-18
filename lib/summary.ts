// 홈 카드와 목록에 보여 줄 글 요약을 만들어요.
import { chaptersOf, type Chapter, type Item, KIND_LABEL } from "./storage";

export type Summary = {
  id: string; // 목록에 보이는 글(작품, 단편, 썰, 메모)의 id
  openId: string; // 눌렀을 때 여는 글. 작품이면 이어 쓸 화
  kind: Exclude<Item["kind"], "chapter">;
  kindLabel: string;
  title: string;
  where: string; // 작품이면 "1부 · 3화"
  lastLine: string; // 마지막으로 쓴 줄
  chars: number; // 글자 수(띄어쓰기 포함)
  updatedAt: number;
};

function lastLine(body: string): string {
  const lines = body.split("\n").map((l) => l.trim()).filter(Boolean);
  const line = lines[lines.length - 1] ?? "";
  return line.length > 80 ? "…" + line.slice(-80) : line;
}

export function summarize(all: Item[], countSpaces = true): Summary[] {
  const count = (t: string) => (countSpaces ? t.length : t.replace(/\s/g, "").length);
  const out: Summary[] = [];
  for (const item of all) {
    if (item.kind === "chapter" || item.trashedAt) continue;
    if (item.kind === "long") {
      const groups = chaptersOf(item, all);
      const flat = groups.flatMap((g) => g.chapters.map((c) => ({ c, part: g.part })));
      const pick =
        flat.find((x) => x.c.id === item.lastChapterId) ?? flat[flat.length - 1];
      out.push({
        id: item.id,
        openId: pick?.c.id ?? item.id,
        kind: "long",
        kindLabel: KIND_LABEL.long,
        title: item.title || "제목 없는 작품",
        where: pick ? `${pick.part.title} · ${pick.c.title || "제목 없는 화"}` : "아직 화가 없어요",
        lastLine: pick ? lastLine(pick.c.body) : "",
        chars: flat.reduce((n, x) => n + count(x.c.body), 0),
        updatedAt: item.updatedAt,
      });
    } else {
      out.push({
        id: item.id,
        openId: item.id,
        kind: item.kind,
        kindLabel: KIND_LABEL[item.kind],
        title: item.title || "제목 없음",
        where: "",
        lastLine: lastLine(item.body),
        chars: count(item.body),
        updatedAt: item.updatedAt,
      });
    }
  }
  return out.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function isChapter(item: Item | undefined): item is Chapter {
  return item?.kind === "chapter";
}
