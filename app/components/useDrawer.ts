"use client";

import { useCallback, useEffect, useState } from "react";
import { getAllItems, getMeta, type Item } from "@/lib/storage";

// 저장된 글 목록과 백업 기록을 화면에 알려 주는 공용 상태예요.
export function useDrawer() {
  const [items, setItems] = useState<Item[]>([]);
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(null);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    const [list, last] = await Promise.all([getAllItems(), getMeta<number>("lastBackupAt")]);
    setItems(list);
    setLastBackupAt(last ?? null);
    setReady(true);
  }, []);

  useEffect(() => {
    // 처음 열 때 한 번 브라우저 저장소에서 읽어 와요.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
  }, [refresh]);

  return { items, lastBackupAt, ready, refresh };
}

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
