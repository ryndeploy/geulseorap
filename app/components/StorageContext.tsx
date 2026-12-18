"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { downloadBackup, getAllItems, getMeta, type Item } from "@/lib/storage";

type StorageState = {
  items: Item[];
  loaded: boolean;
  lastBackupAt: number | null;
  refresh: () => Promise<void>;
  backup: () => Promise<void>;
  say: (message: string) => void;
};

const Ctx = createContext<StorageState | null>(null);

export function StorageProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Item[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [list, last] = await Promise.all([getAllItems(), getMeta<number>("lastBackupAt")]);
    setItems(list);
    setLastBackupAt(last ?? null);
    setLoaded(true);
  }, []);

  useEffect(() => {
    // 처음 열 때 한 번 브라우저 저장소에서 읽어 와요.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
  }, [refresh]);

  const say = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 3000);
  }, []);

  const backup = useCallback(async () => {
    const label = await downloadBackup();
    await refresh();
    say(label === "아직 없어요" ? "백업 파일을 받았어요. 아직 저장된 글은 없어요." : `백업 파일을 받았어요. ${label}`);
  }, [refresh, say]);

  return (
    <Ctx.Provider value={{ items, loaded, lastBackupAt, refresh, backup, say }}>
      {children}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </Ctx.Provider>
  );
}

export function useStorage() {
  const v = useContext(Ctx);
  if (!v) throw new Error("StorageProvider 안에서만 쓸 수 있어요.");
  return v;
}
