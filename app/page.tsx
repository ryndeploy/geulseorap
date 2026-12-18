"use client";

import { summarize } from "@/lib/summary";
import { ContinueCarousel } from "./components/ContinueCarousel";
import { NewPiece } from "./components/NewPiece";
import { BackupReminder, PrivateWindowWarning } from "./components/Notices";
import { RecentList } from "./components/RecentList";
import { useStorage } from "./components/StorageContext";
import { StorageSettings } from "./components/StorageSettings";
import { ThemePicker } from "./components/ThemePicker";
import { useNow } from "./components/useNow";

export default function Home() {
  const { items, loaded, lastBackupAt, refresh, backup, say } = useStorage();
  const now = useNow();
  const list = summarize(items);

  return (
    <main className="page">
      <ThemePicker className="phone-only" />
      <h1>글 쓰기</h1>
      <PrivateWindowWarning />
      <BackupReminder lastBackupAt={lastBackupAt} hasItems={items.length > 0} onBackup={backup} />

      {loaded && list.length === 0 ? (
        <section className="card welcome">
          <h2>첫 글을 만들어 보세요</h2>
          <p className="hint">
            장편은 작품 안에 부와 화를 나눠 쓰고, 단편과 썰과 메모는 한 장씩 써요. 쓴 글은 이
            브라우저에 저장돼요.
          </p>
          <NewPiece />
        </section>
      ) : (
        <>
          <section className="card">
            <div className="card-head">
              <h2>이어 쓰기</h2>
              <span className="hint">최근에 쓴 글 {Math.min(list.length, 8)}개</span>
            </div>
            {loaded && <ContinueCarousel list={list.slice(0, 8)} now={now} />}
          </section>

          <section className="card">
            <div className="card-head">
              <h2>새로 만들기</h2>
            </div>
            <NewPiece />
          </section>

          <section className="card">
            <div className="card-head">
              <h2>쓰는 중인 글</h2>
              <span className="hint">{list.length}개</span>
            </div>
            <RecentList list={list} now={now} />
          </section>
        </>
      )}

      <StorageSettings
        items={items}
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
