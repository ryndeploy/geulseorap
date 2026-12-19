// 불러오기: 텍스트(.txt, .md), 워드(.docx), 한글(.hwpx) 파일에서 글자만 읽어 와요.
// 파일은 이 브라우저 안에서만 읽어요. 어디로도 보내지 않아요.
import { addChapter, createPiece, createWork, getAllItems, saveItem, StorageError, type PieceKind, type Work } from "@/lib/storage";
import { textToHtml } from "../write/html";

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
export const ACCEPT = ".txt,.md,.docx,.hwpx,text/plain";

export class ImportError extends Error {}

export async function readFileText(file: File): Promise<string> {
  if (file.size > MAX_IMPORT_BYTES) throw new ImportError("10MB보다 큰 파일은 불러올 수 없어요.");
  const name = file.name.toLowerCase();
  if (name.endsWith(".hwp")) {
    throw new ImportError("한글 파일(.hwp)은 바로 읽지 못해요. 한글에서 '다른 이름으로 저장'으로 .hwpx나 .docx로 바꿔 저장한 뒤 올려 주세요.");
  }
  if (name.endsWith(".doc")) {
    throw new ImportError("예전 워드 파일(.doc)은 바로 읽지 못해요. 워드에서 .docx로 저장한 뒤 올려 주세요.");
  }
  const buf = await file.arrayBuffer();
  if (name.endsWith(".docx")) return clean(await readZipXml(buf, /^word\/document\.xml$/, "w:p", "w:t", "w:tab", "w:br"));
  if (name.endsWith(".hwpx")) return clean(await readZipXml(buf, /^Contents\/section\d+\.xml$/, "hp:p", "hp:t", "hp:tab", "hp:lineBreak"));
  return clean(decodeText(buf));
}

// UTF-8로 읽고, 깨지면 예전 한글 인코딩(EUC-KR, CP949)으로 다시 읽어요.
function decodeText(buf: ArrayBuffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    try {
      return new TextDecoder("euc-kr").decode(buf);
    } catch {
      return new TextDecoder("utf-8").decode(buf);
    }
  }
}

function clean(text: string) {
  return text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ");
}

// 압축 파일 안의 XML에서 문단마다 글자를 모아요. 표 안의 문단도 한 줄씩 들어와요.
async function readZipXml(buf: ArrayBuffer, pattern: RegExp, pTag: string, tTag: string, tabTag: string, brTag: string) {
  const JSZip = (await import("jszip")).default;
  let zip: Awaited<ReturnType<typeof JSZip.loadAsync>>;
  try {
    zip = await JSZip.loadAsync(buf);
  } catch {
    throw new ImportError("파일을 열지 못했어요. 깨졌거나 다른 형식의 파일인 것 같아요.");
  }
  const names = Object.keys(zip.files)
    .filter((n) => pattern.test(n))
    .sort((a, b) => (Number(a.match(/(\d+)\.xml$/)?.[1] ?? 0) || 0) - (Number(b.match(/(\d+)\.xml$/)?.[1] ?? 0) || 0));
  if (names.length === 0) throw new ImportError("파일 안에서 글을 찾지 못했어요.");
  const lines: string[] = [];
  for (const n of names) {
    const xml = await zip.files[n].async("string");
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    for (const p of Array.from(doc.getElementsByTagName(pTag))) {
      let line = "";
      const walk = (node: Element) => {
        for (const c of Array.from(node.children)) {
          if (c.tagName === pTag) continue; // 안에 든 다른 문단은 따로 읽어요
          if (c.tagName === tTag) line += c.textContent ?? "";
          else if (c.tagName === tabTag) line += "\t";
          else if (c.tagName === brTag) line += "\n";
          else walk(c);
        }
      };
      walk(p);
      lines.push(line);
    }
  }
  return lines.join("\n");
}

/* ---- 나누기 ---- */

export type SplitRule = "heading" | "blank" | "none";
export type Part = { title: string; body: string };

// "1화", "제3장", "12회", "프롤로그", "# 제목" 같은 줄을 화 제목으로 봐요.
const HEADING =
  /^\s*(?:#{1,3}\s*)?((?:제\s*)?\d{1,4}\s*(?:화|장|회|편)(?:[\s.:)\]].*)?|프롤로그.*|에필로그.*|외전.*|번외.*|(?:chapter|ch\.?)\s*\d+.*|prologue.*|epilogue.*)\s*$/i;

const trimLines = (lines: string[]) => {
  let a = 0;
  let b = lines.length;
  while (a < b && !lines[a].trim()) a++;
  while (b > a && !lines[b - 1].trim()) b--;
  return lines.slice(a, b);
};

// 문장처럼 끝나는 줄("3회 연속 졌다." 같은)은 제목으로 보지 않아요.
const isHeading = (l: string) => l.trim().length <= 40 && HEADING.test(l) && !/[.!?…"'」』]\s*$/.test(l);

export function splitText(text: string, rule: SplitRule, fallbackTitle: string): Part[] {
  const lines = text.split("\n");
  if (rule === "heading") {
    const out: { title: string; lines: string[] }[] = [];
    let cur: { title: string; lines: string[] } | null = null;
    for (const l of lines) {
      if (isHeading(l)) {
        cur = { title: l.replace(/^\s*#{1,3}\s*/, "").trim(), lines: [] };
        out.push(cur);
      } else {
        if (!cur) {
          cur = { title: "앞부분", lines: [] };
          out.push(cur);
        }
        cur.lines.push(l);
      }
    }
    const parts = out.map((p) => ({ title: p.title, body: trimLines(p.lines).join("\n") })).filter((p) => p.body || p.title !== "앞부분");
    return parts.length ? parts : [{ title: fallbackTitle, body: trimLines(lines).join("\n") }];
  }
  if (rule === "blank") {
    const chunks: string[][] = [];
    let cur: string[] = [];
    let blanks = 0;
    for (const l of lines) {
      if (!l.trim()) {
        blanks++;
        cur.push(l);
        continue;
      }
      if (blanks >= 3 && trimLines(cur).length) {
        chunks.push(cur);
        cur = [];
      }
      blanks = 0;
      cur.push(l);
    }
    chunks.push(cur);
    const parts = chunks
      .map((c) => trimLines(c))
      .filter((c) => c.length)
      .map((c, i) => {
        // 첫 줄이 짧고 다음 줄이 비었으면 그 줄을 제목으로 써요.
        if (c.length > 2 && c[0].trim().length <= 40 && !c[1].trim()) return { title: c[0].trim(), body: trimLines(c.slice(1)).join("\n") };
        return { title: `${i + 1}화`, body: c.join("\n") };
      });
    return parts.length ? parts : [{ title: fallbackTitle, body: "" }];
  }
  return [{ title: fallbackTitle, body: trimLines(lines).join("\n") }];
}

export function countHeadings(text: string) {
  return text.split("\n").filter(isHeading).length;
}

/* ---- 넣기 ---- */

export type Target = { kind: "newWork"; title: string } | { kind: "work"; workId: string } | { kind: "piece"; piece: PieceKind };

// 넣은 뒤 열 곳을 돌려줘요.
export async function importParts(parts: Part[], target: Target): Promise<{ href: string; message: string }> {
  if (parts.length === 0) throw new ImportError("넣을 글이 없어요.");
  const fill = async <T extends { body: string; title: string }>(item: T, p: Part) =>
    saveItem({ ...item, title: p.title || item.title, body: p.body, doc: textToHtml(p.body) } as never);

  if (target.kind === "piece") {
    let firstId = "";
    for (const p of parts) {
      const piece = await createPiece(target.piece, p.title);
      await fill(piece, p);
      firstId ||= piece.id;
    }
    const where = { short: "/short/", ssul: "/ssul/", memo: "/memo/" }[target.piece];
    const label = { short: "단편", ssul: "썰", memo: "메모" }[target.piece];
    return {
      href: parts.length === 1 ? `/write/?id=${encodeURIComponent(firstId)}` : where,
      message: `${label} ${parts.length}개를 불러왔어요.`,
    };
  }

  let work: Work;
  let partId: string;
  let firstSlot: { id: string } | null = null;
  if (target.kind === "newWork") {
    const made = await createWork(target.title);
    work = made.work;
    partId = work.parts[0].id;
    firstSlot = made.chapter;
  } else {
    const found = (await getAllItems()).find((i) => i.id === target.workId);
    if (!found || found.kind !== "long" || found.trashedAt) throw new StorageError("작품을 찾지 못했어요.");
    work = found;
    partId = work.parts[work.parts.length - 1].id;
  }
  for (const [i, p] of parts.entries()) {
    if (i === 0 && firstSlot) {
      const all = await getAllItems();
      const ch = all.find((x) => x.id === firstSlot!.id);
      if (ch) await fill(ch, p);
      continue;
    }
    const ch = await addChapter(work.id, partId, p.title);
    await fill(ch, p);
  }
  return {
    href: `/long/work/?id=${encodeURIComponent(work.id)}`,
    message: target.kind === "newWork" ? `새 장편에 ${parts.length}화를 불러왔어요.` : `작품 맨 뒤에 ${parts.length}화를 붙였어요.`,
  };
}
