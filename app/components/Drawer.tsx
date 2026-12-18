"use client";

import { useState } from "react";
import { downloadBackup, type Item } from "@/lib/storage";
import { BackupReminder, FirstVisitNotice, PrivateWindowWarning } from "./Notices";
import { SavedList } from "./SavedList";
import { StorageSettings } from "./StorageSettings";
import { TrialWriter } from "./TrialWriter";
import { useDrawer } from "./useDrawer";

export function Drawer() {
  const { items, lastBackupAt, refresh } = useDrawer();
  const [editing, setEditing] = useState<Item | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const say = (message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 3000);
  };

  const backup = async () => {
    const count = await downloadBackup();
    await refresh();
    say(`글 ${count}개를 백업 파일로 받았어요.`);
  };

  return (
    <>
      <FirstVisitNotice />
      <main className="home">
        <p className="label">글서랍</p>
        <h1>글 쓰기</h1>
        <PrivateWindowWarning />
        <BackupReminder lastBackupAt={lastBackupAt} hasItems={items.length > 0} onBackup={backup} />
        <p className="soon">
          장편, 단편, 썰, 메모를 서랍처럼 나눠 정리하는 곳이 될 거예요. 지금은 저장 기능부터
          만들었어요.
        </p>
        <TrialWriter editing={editing} onSaved={refresh} />
        <SavedList items={items} onOpen={setEditing} />
        <StorageSettings
          itemCount={items.length}
          lastBackupAt={lastBackupAt}
          onBackup={backup}
          onRestored={async (m) => {
            await refresh();
            say(m);
          }}
        />
      </main>
      <footer className="storage-footer">
        <span className="dot" aria-hidden="true" />
        <span>브라우저에 저장 중</span>
        <a href="#storage">자세히</a>
        <button className="small" onClick={backup}>
          백업
        </button>
      </footer>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}
