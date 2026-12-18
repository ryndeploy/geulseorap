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
