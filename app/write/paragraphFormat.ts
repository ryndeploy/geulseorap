// 한글의 "문단 모양"과 같은 것: 정렬, 여백, 첫 줄(들여쓰기·내어쓰기), 줄 간격, 문단 위·아래 간격, 줄 나눔.
// 문단(본문, 소제목)마다 값을 따로 가져요. 값이 없으면 한글 기본값을 써요.
import { Extension } from "@tiptap/core";

export type Align = "justify" | "left" | "center" | "right" | "distribute" | "divide";

export type ParagraphFormat = {
  align: Align | null; // 없으면 양쪽 정렬
  marginLeft: number | null; // pt
  marginRight: number | null; // pt
  firstLine: number | null; // pt. 0보다 크면 들여쓰기, 작으면 내어쓰기
  lineHeight: number | null; // %. 없으면 160
  spaceBefore: number | null; // pt
  spaceAfter: number | null; // pt
  breakBy: "char" | "word" | null; // 한글 줄 나눔: 글자(기본) 또는 어절
};

export const DEFAULT_FORMAT: Required<{ [K in keyof ParagraphFormat]: NonNullable<ParagraphFormat[K]> }> = {
  align: "justify",
  marginLeft: 0,
  marginRight: 0,
  firstLine: 0,
  lineHeight: 160,
  spaceBefore: 0,
  spaceAfter: 0,
  breakBy: "char",
};

export const ALIGNS: { value: Align; label: string }[] = [
  { value: "justify", label: "양쪽 정렬" },
  { value: "left", label: "왼쪽 정렬" },
  { value: "center", label: "가운데 정렬" },
  { value: "right", label: "오른쪽 정렬" },
  { value: "distribute", label: "배분 정렬" },
  { value: "divide", label: "나눔 정렬" },
];

const ALIGN_VALUES = new Set(ALIGNS.map((a) => a.value));

const num = (v: string | null | undefined) => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    paragraphFormat: {
      setParagraphFormat: (attrs: Partial<ParagraphFormat>) => ReturnType;
    };
  }
}

const TYPES = ["paragraph", "heading"];

// 한 문단의 값을 CSS로 바꿔요. 에디터와 내보내기(6단계)에서 같이 써요.
export function formatStyle(a: Partial<ParagraphFormat>): string {
  const out: string[] = [];
  if (a.align && a.align !== "justify") {
    const css = a.align === "distribute" || a.align === "divide" ? "justify" : a.align;
    out.push(`text-align: ${css}`);
  }
  const fl = a.firstLine ?? 0;
  const ml = a.marginLeft ?? 0;
  if (ml) out.push(`margin-left: ${ml}pt`);
  if (a.marginRight) out.push(`margin-right: ${a.marginRight}pt`);
  if (fl > 0) out.push(`text-indent: ${fl}pt`);
  if (fl < 0) out.push(`text-indent: ${fl}pt`, `padding-left: ${-fl}pt`);
  if (a.lineHeight) out.push(`line-height: ${a.lineHeight / 100}`);
  if (a.spaceBefore) out.push(`margin-top: ${a.spaceBefore}pt`);
  if (a.spaceAfter) out.push(`margin-bottom: ${a.spaceAfter}pt`);
  if (a.breakBy === "word") out.push("word-break: keep-all");
  return out.join("; ");
}

export const ParagraphFormatExtension = Extension.create({
  name: "paragraphFormat",

  addGlobalAttributes() {
    const attr = (key: keyof ParagraphFormat, parse: (el: HTMLElement) => unknown) => ({
      default: null,
      parseHTML: parse,
      // 모양은 아래 "style" 하나로 모아서 그려요. 여기서는 값을 data-로 남겨 다시 열 때 읽어요.
      renderHTML: (attrs: Record<string, unknown>) =>
        attrs[key] == null ? {} : { [`data-${key.toLowerCase()}`]: String(attrs[key]) },
    });
    return [
      {
        types: TYPES,
        attributes: {
          align: attr("align", (el) => {
            const d = el.getAttribute("data-align");
            if (d && ALIGN_VALUES.has(d as Align)) return d;
            // 예전(왼쪽·가운데·오른쪽만 있던 때)에 저장한 글
            const t = el.style.textAlign;
            return t === "left" || t === "center" || t === "right" ? t : null;
          }),
          marginLeft: attr("marginLeft", (el) => num(el.getAttribute("data-marginleft"))),
          marginRight: attr("marginRight", (el) => num(el.getAttribute("data-marginright"))),
          firstLine: attr("firstLine", (el) => num(el.getAttribute("data-firstline"))),
          lineHeight: attr("lineHeight", (el) => num(el.getAttribute("data-lineheight"))),
          spaceBefore: attr("spaceBefore", (el) => num(el.getAttribute("data-spacebefore"))),
          spaceAfter: attr("spaceAfter", (el) => num(el.getAttribute("data-spaceafter"))),
          breakBy: attr("breakBy", (el) => {
            const v = el.getAttribute("data-breakby");
            return v === "word" || v === "char" ? v : null;
          }),
          // 실제로 보이는 모양(style)은 위 값들을 모아 한 번에 만들어요.
          formatStyle: {
            default: null,
            parseHTML: () => null,
            renderHTML: (attrs: Record<string, unknown>) => {
              const style = formatStyle(attrs as Partial<ParagraphFormat>);
              return style ? { style } : {};
            },
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      setParagraphFormat:
        (attrs) =>
        ({ commands }) => {
          let ok = false;
          for (const t of TYPES) ok = commands.updateAttributes(t, attrs) || ok;
          return ok;
        },
    };
  },
});
