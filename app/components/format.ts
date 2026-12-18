export function timeLabel(t: number) {
  return new Date(t).toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" });
}

export function dateLabel(t: number) {
  return new Date(t).toLocaleDateString("ko-KR", { month: "long", day: "numeric" });
}

export function sizeLabel(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))}KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(1)}GB`;
}

// 오늘이면 시간만, 아니면 날짜만 보여 줘요.
export function whenLabel(t: number, now: number) {
  const a = new Date(t);
  const b = new Date(now);
  const sameDay = a.toDateString() === b.toDateString();
  return sameDay ? `오늘 ${timeLabel(t)}` : dateLabel(t);
}

export function charsLabel(n: number) {
  return `${n.toLocaleString("ko-KR")}자`;
}

// 받침이 있는지 봐요. 한글 음절과 숫자, 영어 일부를 읽어요.
// 반환값: 0 받침 없음, 1 받침 있음, 2 ㄹ 받침
function finalSound(word: string): 0 | 1 | 2 {
  const s = word.replace(/[\s"'”’)\]}.,!?…~]+$/u, "");
  const ch = s.at(-1);
  if (!ch) return 0;
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) {
    const jong = (code - 0xac00) % 28;
    if (jong === 0) return 0;
    return jong === 8 ? 2 : 1;
  }
  // 숫자: 영 일 이 삼 사 오 육 칠 팔 구
  const digit = "0123456789".indexOf(ch);
  if (digit >= 0) return ([1, 2, 0, 1, 0, 0, 1, 2, 2, 0] as const)[digit];
  // 영어는 흔한 끝소리만 봐요.
  const lower = ch.toLowerCase();
  if (lower === "l") return 2;
  if ("mnbkpt".includes(lower)) return 1;
  return 0;
}

type Pair = "을/를" | "이/가" | "은/는" | "과/와" | "으로/로";

// josa("2화", "을/를") → "2화를"
export function josa(word: string, pair: Pair) {
  const [withF, withoutF] = pair.split("/");
  const f = finalSound(word);
  if (pair === "으로/로") return word + (f === 1 ? withF : withoutF);
  return word + (f === 0 ? withoutF : withF);
}

// 따옴표로 감싼 제목에 조사를 붙여요. 빈 제목은 "제목 없음"으로 보여요.
export function quoted(title: string | undefined, pair?: Pair, empty = "제목 없음") {
  const t = (title ?? "").trim() || empty;
  if (!pair) return `"${t}"`;
  return `"${t}"${josa(t, pair).slice(t.length)}`;
}
