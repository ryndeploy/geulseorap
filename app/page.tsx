"use client";

import { BackupReminder, PrivateWindowWarning } from "./components/Notices";
import { useStorage } from "./components/StorageContext";
import { StorageSettings } from "./components/StorageSettings";
import { ThemePicker } from "./components/ThemePicker";

export default function Home() {
  const { items, lastBackupAt, refresh, backup, say } = useStorage();

  return (
    <main className="page">
      <ThemePicker className="phone-only" />
      <h1>글 쓰기</h1>
      <PrivateWindowWarning />
      <BackupReminder lastBackupAt={lastBackupAt} hasItems={items.length > 0} onBackup={backup} />
      <section className="card">
        <div className="card-head">
          <h2>이어 쓰기</h2>
          <span className="badge">3단계에서 만들어요</span>
        </div>
        <p className="hint">
          최근에 쓰던 글이 옆으로 넘기는 카드로 여기에 나와요. 쓰는 중인 글 목록과 새로 만들기
          버튼도 이 화면에 들어와요.
        </p>
      </section>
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
  );
}
