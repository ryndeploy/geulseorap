"use client";

import { useEffect, useState } from "react";

// 지금 시각. 1분마다 바뀌어요. ("오늘 오후 3:20" 같은 표시에 써요.)
export function useNow() {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}
