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
