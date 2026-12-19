"use client";

import Link from "next/link";
import { useState } from "react";
import { ImportDialog } from "./io/ImportDialog";
import { summarize } from "@/lib/summary";
import { ContinueCarousel, ContinueGrid } from "./components/ContinueCarousel";
import { NewButtons } from "./components/NewPiece";
import { BackupReminder, PrivateWindowWarning } from "./components/Notices";
import { RecentList } from "./components/RecentList";
import { useSettings } from "./components/Settings";
import { useStorage } from "./components/StorageContext";
import { useNow } from "./components/useNow";

export default function Home() {
  const { items, loaded, lastBackupAt, backup } = useStorage();
  const { settings } = useSettings();
  const now = useNow();
  const list = summarize(items, settings.countSpaces);
  const [importing, setImporting] = useState(false);

  return (
    <main className="page page-wide">
      <div className="page-head">
        <h1>글 쓰기</h1>
        <span className="row head-actions">
          <button className="small" onClick={() => setImporting(true)}>
            불러오기
          </button>
          <Link href="/settings/" className="icon-link phone-only" aria-label="설정">
            ⚙
          </Link>
        </span>
      </div>
      {importing && <ImportDialog onClose={() => setImporting(false)} />}
      <PrivateWindowWarning />
      <BackupReminder lastBackupAt={lastBackupAt} hasItems={list.length > 0} onBackup={backup} />

      {!loaded ? null : list.length === 0 ? (
        <section className="card welcome">
          <h2>첫 글을 만들어 보세요</h2>
          <p className="hint">
            장편은 작품 안에 부와 화를 나눠 쓰고, 단편과 썰과 메모는 한 장씩 써요. 쓴 글은 이
            브라우저에 저장돼요.
          </p>
          <NewButtons />
        </section>
      ) : (
        <div className="home-grid">
          <div className="home-main">
            <section className="card">
              <div className="card-head">
                <h2>이어 쓰기</h2>
                <span className="hint">최근에 쓴 글</span>
              </div>
              <div className="phone-block">
                <ContinueCarousel list={list.slice(0, 8)} now={now} />
              </div>
              <div className="desk-block">
                <ContinueGrid list={list.slice(0, 6)} now={now} />
              </div>
            </section>
            <section className="card desk-block">
              <div className="card-head">
                <h2>새로 만들기</h2>
              </div>
              <NewButtons />
            </section>
          </div>
          <section className="card home-side">
            <div className="card-head">
              <h2>쓰는 중인 글</h2>
              <span className="hint">{list.length}개</span>
            </div>
            <RecentList list={list} now={now} />
          </section>
        </div>
      )}
    </main>
  );
}
