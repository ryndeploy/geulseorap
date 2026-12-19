// 내보내기: 텍스트(.txt), 워드(.docx), PDF(인쇄 창에서 저장).
// 모두 이 브라우저 안에서 만들어요. 어디로도 보내지 않아요.
import { blockText, isKind, normalize, isColor, type Kind } from "../write/blocks";
import { escapeHtml, postingText } from "../write/html";

export type ExportFormat = "txt" | "docx" | "pdf";
export type BlockMode = "shape" | "text";

export type ExportDoc = {
  title: string;
  html: string; // 에디터 본문(HTML)
  note: string; // 옆 메모 칸
};

export type ExportJob = {
  fileName: string;
  heading?: string; // 작품 제목(장편일 때)
  intro?: string; // 작품 소개
  docs: ExportDoc[];
  extraNotes: { title: string; body: string }[]; // 작품에 붙인 메모 같은 것
  format: ExportFormat;
  blocks: BlockMode;
  withNotes: boolean;
  pageBreak: boolean;
  fontPt: number;
};

export function safeFileName(name: string) {
  const s = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return s || "글서랍";
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function runExport(job: ExportJob): Promise<string> {
  if (job.format === "txt") {
    download(new Blob([toText(job)], { type: "text/plain;charset=utf-8" }), `${safeFileName(job.fileName)}.txt`);
    return `${job.fileName}.txt`;
  }
  if (job.format === "docx") {
    const blob = await toDocx(job);
    download(blob, `${safeFileName(job.fileName)}.docx`);
    return `${job.fileName}.docx`;
  }
  printPdf(job);
  return "";
}

/* ---- 텍스트 ---- */

// 화 사이는 빈 줄 세 개. 불러오기의 "빈 줄 세 개로 나누기"로 다시 나눌 수 있어요.
function toText(job: ExportJob) {
  const out: string[] = [];
  if (job.heading) {
    out.push(job.heading);
    if (job.intro?.trim()) out.push("", job.intro.trim());
    out.push("", "", "");
  }
  job.docs.forEach((d, i) => {
    if (i > 0) out.push("", "", "");
    out.push(d.title || "제목 없음", "", postingText(d.html));
    if (job.withNotes && d.note.trim()) out.push("", "[메모]", d.note.trim());
  });
  if (job.withNotes) {
    for (const n of job.extraNotes) out.push("", "", "", `[메모] ${n.title || "제목 없음"}`, "", n.body.trim());
  }
  return out.join("\n").replace(/\n{5,}/g, "\n\n\n\n") + "\n";
}

/* ---- 워드 ---- */

type Docx = typeof import("docx");
type Inline = InstanceType<Docx["TextRun"]>;
type Block = InstanceType<Docx["Paragraph"]> | InstanceType<Docx["Table"]>;
type RunStyle = { bold?: boolean; italics?: boolean; underline?: boolean; strike?: boolean; color?: string; font?: string; size?: number };

const pt = (n: number) => Math.round(n * 20); // twip
const half = (n: number) => Math.round(n * 2); // 반 포인트

function hexColor(css: string | undefined | null): string | undefined {
  if (!css) return undefined;
  const c = css.trim();
  let m = c.match(/^#([0-9a-f]{6})$/i);
  if (m) return m[1].toUpperCase();
  m = c.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i);
  if (m) return (m[1] + m[1] + m[2] + m[2] + m[3] + m[3]).toUpperCase();
  m = c.match(/^rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/i);
  if (m) return [m[1], m[2], m[3]].map((v) => Math.min(255, Number(v)).toString(16).padStart(2, "0")).join("").toUpperCase();
  return undefined;
}

function firstFont(css: string | undefined | null) {
  if (!css) return undefined;
  const f = css.split(",")[0]?.trim().replace(/^["']|["']$/g, "");
  return f || undefined;
}

function sizePt(css: string | undefined | null) {
  if (!css) return undefined;
  const m = css.match(/^([\d.]+)pt$/);
  if (m) return Number(m[1]);
  const px = css.match(/^([\d.]+)px$/);
  return px ? Number(px[1]) * 0.75 : undefined;
}

function runs(D: Docx, node: Node, style: RunStyle, out: Inline[]) {
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === 3) {
      const text = child.textContent ?? "";
      if (!text) continue;
      out.push(
        new D.TextRun({
          text,
          bold: style.bold,
          italics: style.italics,
          strike: style.strike,
          underline: style.underline ? {} : undefined,
          color: style.color,
          font: style.font ? { name: style.font, eastAsia: style.font } : undefined,
          size: style.size ? half(style.size) : undefined,
        }),
      );
      continue;
    }
    if (!(child instanceof HTMLElement)) continue;
    const tag = child.tagName.toLowerCase();
    if (tag === "br") {
      out.push(new D.TextRun({ text: "", break: 1 }));
      continue;
    }
    const next: RunStyle = { ...style };
    if (tag === "strong" || tag === "b") next.bold = true;
    if (tag === "em" || tag === "i") next.italics = true;
    if (tag === "u") next.underline = true;
    if (tag === "s" || tag === "strike" || tag === "del") next.strike = true;
    const color = hexColor(child.style.color);
    if (color) next.color = color;
    const font = firstFont(child.style.fontFamily);
    if (font) next.font = font;
    const size = sizePt(child.style.fontSize);
    if (size) next.size = size;
    runs(D, child, next, out);
  }
}

const num = (v: string | null) => (v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : undefined);

function paragraphOptions(D: Docx, el: HTMLElement) {
  const align = el.getAttribute("data-align");
  const alignment =
    align === "left"
      ? D.AlignmentType.LEFT
      : align === "center"
        ? D.AlignmentType.CENTER
        : align === "right"
          ? D.AlignmentType.RIGHT
          : align === "distribute"
            ? D.AlignmentType.DISTRIBUTE
            : D.AlignmentType.JUSTIFIED;
  const first = num(el.getAttribute("data-firstline")) ?? 0;
  const left = num(el.getAttribute("data-marginleft")) ?? 0;
  const right = num(el.getAttribute("data-marginright")) ?? 0;
  const line = num(el.getAttribute("data-lineheight"));
  const before = num(el.getAttribute("data-spacebefore"));
  const after = num(el.getAttribute("data-spaceafter"));
  return {
    alignment,
    indent: {
      left: left || first < 0 ? pt(left + (first < 0 ? -first : 0)) : undefined,
      right: right ? pt(right) : undefined,
      firstLine: first > 0 ? pt(first) : undefined,
      hanging: first < 0 ? pt(-first) : undefined,
    },
    spacing: {
      line: line ? Math.round((240 * line) / 100) : undefined,
      before: before ? pt(before) : undefined,
      after: after ? pt(after) : undefined,
    },
  };
}

function blockBox(D: Docx, kind: Kind, raw: string, mode: BlockMode): Block[] {
  const data = normalize(raw);
  const lines = blockText(kind, data).split("\n");
  if (mode === "text") return lines.map((l) => new D.Paragraph({ children: [new D.TextRun(l)] }));
  const color = kind === "status" && isColor(data.color) ? data.color.slice(1).toUpperCase() : "B8B8B8";
  const border = { style: D.BorderStyle.SINGLE, size: 6, color };
  return [
    new D.Table({
      width: { size: 100, type: D.WidthType.PERCENTAGE },
      borders: { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border },
      rows: [
        new D.TableRow({
          children: [
            new D.TableCell({
              shading: { type: D.ShadingType.CLEAR, color: "auto", fill: "F4F4F2" },
              margins: { top: 120, bottom: 120, left: 160, right: 160 },
              children: lines.map(
                (l, i) =>
                  new D.Paragraph({
                    alignment: D.AlignmentType.LEFT,
                    children: [new D.TextRun({ text: l, bold: i === 0 && /^\[.*\]$/.test(l) })],
                  }),
              ),
            }),
          ],
        }),
      ],
    }),
    new D.Paragraph({}),
  ];
}

function htmlBlocks(D: Docx, html: string, job: ExportJob): Block[] {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = doc.body.firstElementChild;
  if (!root) return [];
  const out: Block[] = [];
  for (const el of Array.from(root.children) as HTMLElement[]) {
    const tag = el.tagName.toLowerCase();
    const kind = el.getAttribute("data-sb");
    if (isKind(kind)) {
      out.push(...blockBox(D, kind, el.getAttribute("data-sb-data") ?? "", job.blocks));
    } else if (tag === "hr") {
      out.push(new D.Paragraph({ alignment: D.AlignmentType.CENTER, spacing: { before: 240, after: 240 }, children: [new D.TextRun({ text: "* * *", color: "808080" })] }));
    } else if (tag === "ul" || tag === "ol") {
      Array.from(el.children).forEach((li, i) => {
        const r: Inline[] = [new D.TextRun(tag === "ol" ? `${i + 1}. ` : "- ")];
        runs(D, li, {}, r);
        out.push(new D.Paragraph({ children: r }));
      });
    } else if (tag === "blockquote") {
      for (const p of Array.from(el.children) as HTMLElement[]) {
        const r: Inline[] = [];
        runs(D, p, { color: "666666" }, r);
        out.push(
          new D.Paragraph({
            ...paragraphOptions(D, p),
            indent: { left: pt(16) },
            border: { left: { style: D.BorderStyle.SINGLE, size: 12, color: "BBBBBB", space: 8 } },
            children: r,
          }),
        );
      }
    } else {
      const head = tag === "h2" ? 1.3 : tag === "h3" ? 1.1 : 0;
      const r: Inline[] = [];
      runs(D, el, head ? { bold: true, size: Math.round(job.fontPt * head) } : {}, r);
      const opts = paragraphOptions(D, el);
      out.push(new D.Paragraph({ ...opts, spacing: head ? { ...opts.spacing, before: opts.spacing.before ?? pt(8), after: opts.spacing.after ?? pt(4) } : opts.spacing, children: r }));
    }
  }
  return out;
}

function noteBlocks(D: Docx, title: string, body: string): Block[] {
  return [
    new D.Paragraph({ spacing: { before: pt(16) }, children: [new D.TextRun({ text: title, bold: true, color: "666666" })] }),
    ...body
      .trim()
      .split("\n")
      .map((l) => new D.Paragraph({ alignment: D.AlignmentType.LEFT, children: [new D.TextRun({ text: l, color: "666666" })] })),
  ];
}

async function toDocx(job: ExportJob): Promise<Blob> {
  const D = await import("docx");
  const children: Block[] = [];
  if (job.heading) {
    children.push(new D.Paragraph({ alignment: D.AlignmentType.CENTER, spacing: { after: pt(12) }, children: [new D.TextRun({ text: job.heading, bold: true, size: half(job.fontPt * 2) })] }));
    if (job.intro?.trim()) {
      children.push(...job.intro.trim().split("\n").map((l) => new D.Paragraph({ alignment: D.AlignmentType.CENTER, children: [new D.TextRun({ text: l, color: "666666" })] })));
    }
  }
  job.docs.forEach((d, i) => {
    const breakBefore = job.pageBreak && (i > 0 || !!job.heading);
    children.push(
      new D.Paragraph({
        pageBreakBefore: breakBefore,
        alignment: D.AlignmentType.LEFT,
        spacing: { before: breakBefore ? 0 : pt(24), after: pt(12) },
        children: [new D.TextRun({ text: d.title || "제목 없음", bold: true, size: half(job.fontPt * 1.6) })],
      }),
    );
    children.push(...htmlBlocks(D, d.html, job));
    if (job.withNotes && d.note.trim()) children.push(...noteBlocks(D, "메모", d.note));
  });
  if (job.withNotes) {
    job.extraNotes.forEach((n, i) => {
      if (i === 0 && job.pageBreak) children.push(new D.Paragraph({ pageBreakBefore: true, children: [] }));
      children.push(...noteBlocks(D, `메모: ${n.title || "제목 없음"}`, n.body));
    });
  }
  const doc = new D.Document({
    creator: "글서랍",
    title: job.fileName,
    styles: {
      default: {
        document: {
          run: { size: half(job.fontPt), font: { name: "맑은 고딕", eastAsia: "맑은 고딕" } },
          paragraph: { spacing: { line: 384 }, alignment: D.AlignmentType.JUSTIFIED },
        },
      },
    },
    sections: [
      {
        properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1701, bottom: 1417, left: 1701, right: 1701 } } },
        children,
      },
    ],
  });
  return D.Packer.toBlob(doc);
}

/* ---- PDF: 인쇄 창에서 "PDF로 저장" ---- */

function textBlockHtml(html: string) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = doc.body.firstElementChild;
  if (!root) return html;
  for (const el of Array.from(root.querySelectorAll("[data-sb]"))) {
    const kind = el.getAttribute("data-sb");
    if (!isKind(kind)) continue;
    const text = blockText(kind, normalize(el.getAttribute("data-sb-data") ?? ""));
    const wrap = doc.createElement("div");
    wrap.innerHTML = text
      .split("\n")
      .map((l) => `<p>${escapeHtml(l)}</p>`)
      .join("");
    el.replaceWith(...Array.from(wrap.childNodes));
  }
  return root.innerHTML;
}

function noteHtml(title: string, body: string) {
  return `<div class="pr-note"><b>${escapeHtml(title)}</b>${body
    .trim()
    .split("\n")
    .map((l) => `<p>${escapeHtml(l)}</p>`)
    .join("")}</div>`;
}

function printPdf(job: ExportJob) {
  document.getElementById("print-root")?.remove();
  const root = document.createElement("div");
  root.id = "print-root";
  root.style.fontSize = `${job.fontPt}pt`;
  const parts: string[] = [];
  if (job.heading) {
    parts.push(`<header class="pr-cover"><h1>${escapeHtml(job.heading)}</h1>${job.intro?.trim() ? `<p>${escapeHtml(job.intro.trim())}</p>` : ""}</header>`);
  }
  job.docs.forEach((d, i) => {
    const brk = job.pageBreak && (i > 0 || !!job.heading) ? " pr-break" : "";
    const body = job.blocks === "text" ? textBlockHtml(d.html) : d.html;
    parts.push(
      `<section class="pr-doc${brk}"><h2 class="pr-title">${escapeHtml(d.title || "제목 없음")}</h2><div class="paper-body pr-body">${body}</div>${
        job.withNotes && d.note.trim() ? noteHtml("메모", d.note) : ""
      }</section>`,
    );
  });
  if (job.withNotes && job.extraNotes.length) {
    parts.push(`<section class="pr-doc${job.pageBreak ? " pr-break" : ""}">${job.extraNotes.map((n) => noteHtml(`메모: ${n.title || "제목 없음"}`, n.body)).join("")}</section>`);
  }
  root.innerHTML = parts.join("");
  document.body.appendChild(root);
  document.documentElement.classList.add("is-printing");
  const before = document.title;
  document.title = safeFileName(job.fileName);
  const cleanup = () => {
    document.documentElement.classList.remove("is-printing");
    root.remove();
    document.title = before;
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);
  // 글꼴과 모양이 자리를 잡을 시간을 조금 줘요.
  setTimeout(() => window.print(), 150);
}
