// 글을 HTML과 꾸밈 없는 글 사이에서 바꾸는 도구. 에디터, 미리보기, 내보내기, 불러오기가 같이 써요.
import { blockText, isKind, normalize } from "./blocks";

export const escapeHtml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// 줄마다 문단 하나로
export function textToHtml(text: string) {
  if (!text) return "";
  return text
    .split("\n")
    .map((line) => (line ? `<p>${escapeHtml(line)}</p>` : "<p></p>"))
    .join("");
}

// 문단마다 한 줄로, 장면 나누기는 "* * *"로 바꾼 꾸밈 없는 글.
export function postingText(html: string) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = doc.body.firstElementChild;
  if (!root) return "";
  const lines: string[] = [];
  for (const el of Array.from(root.children)) {
    const tag = el.tagName.toLowerCase();
    const kind = el.getAttribute("data-sb");
    if (isKind(kind)) lines.push("", blockText(kind, normalize(el.getAttribute("data-sb-data") ?? "")), "");
    else if (tag === "hr") lines.push("", "* * *", "");
    else if (tag === "ul" || tag === "ol") {
      for (const li of Array.from(el.children)) lines.push(`- ${(li.textContent ?? "").trim()}`);
    } else if (tag === "blockquote") {
      for (const p of Array.from(el.children)) lines.push(p.textContent ?? "");
    } else lines.push(el.textContent ?? "");
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

