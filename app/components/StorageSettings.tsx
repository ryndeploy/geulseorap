"use client";

import { useEffect, useRef, useState } from "react";
import {
  BackupError,
  countLabel,
  getMeta,
  getUsage,
  isPersisted,
  readBackup,
  restoreBackup,
  setMeta,
  type Backup,
  type Item,
} from "@/lib/storage";
import { dateLabel, sizeLabel, timeLabel } from "./format";

export function StorageSettings({
  items,
  lastBackupAt,
  onBackup,
  onRestored,
}: {
  items: Item[];
  lastBackupAt: number | null;
  onBackup: () => void;
  onRestored: (message: string) => void;
}) {
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null);
  const [persisted, setPersisted] = useState(false);
  const [reminderOn, setReminderOn] = useState(true);
  const [pending, setPending] = useState<Backup | null>(null);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getUsage().then(setUsage);
    isPersisted().then(setPersisted);
    getMeta<boolean>("reminderOff").then((off) => setReminderOn(!off));
  }, [items, lastBackupAt]);

  const toggleReminder = async () => {
    const next = !reminderOn;
    setReminderOn(next);
    await setMeta("reminderOff", !next);
  };

  const pickFile = async (file: File | undefined) => {
    setError(null);
    if (!file) return;
    try {
      setPending(readBackup(await file.text()));
    } catch (e) {
      setError(e instanceof BackupError ? e.message : "파일을 읽지 못했어요.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const restore = async (mode: "merge" | "replace") => {
    if (!pending) return;
    const added = await restoreBackup(pending, mode);
    setPending(null);
    setConfirmReplace(false);
    onRestored(
      mode === "replace"
        ? `백업의 글로 바꿨어요. ${countLabel(pending.items)}`
        : added === "아직 없어요"
          ? "합쳤어요. 이 브라우저에 있는 글이 모두 더 최근 것이라 바뀐 글은 없어요."
          : `백업에서 합쳤어요. ${added}`,
    );
  };

  return (
    <section className="card" id="storage">
      <div className="card-head">
        <h2>저장과 백업</h2>
      </div>

      <ul className="fine">
        <li>글은 지금 쓰는 이 브라우저에만 저장돼요. 로그인은 없고 서버로 가지 않아요.</li>
        <li>다른 기기나 브라우저에서 이어 쓰려면 전체 백업 파일을 받아서 거기서 불러와 주세요.</li>
        <li>브라우저의 방문 기록이나 사이트 데이터를 지우면 글도 지워져요.</li>
        <li>시크릿 창에서는 창을 닫으면 글이 사라져요.</li>
      </ul>

      <dl className="facts">
        <div>
          <dt>저장된 글</dt>
          <dd>{countLabel(items)}</dd>
        </div>
        <div>
          <dt>마지막 백업</dt>
          <dd>
            {lastBackupAt ? `${dateLabel(lastBackupAt)} ${timeLabel(lastBackupAt)}` : "아직 없어요"}
          </dd>
        </div>
        <div>
          <dt>사용량</dt>
          <dd>{usage ? sizeLabel(usage.used) : "알 수 없어요"}</dd>
        </div>
        <div>
          <dt>오래 보관</dt>
          <dd>{persisted ? "브라우저가 지우지 않게 해 뒀어요" : "아직 요청 전이거나 브라우저가 거절했어요"}</dd>
        </div>
      </dl>

      <div className="row">
        <button className="primary" onClick={onBackup}>
          전체 백업 받기
        </button>
        <button onClick={() => fileRef.current?.click()}>백업 불러오기</button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => pickFile(e.target.files?.[0])}
        />
      </div>
      <p className="hint">
        전체 백업에는 장편(작품, 부, 화), 단편, 썰, 메모와 버전 기록이 다 들어가요. 글서랍으로
        다시 불러오는 파일이에요. 예전에 받은 백업 파일도 그대로 열려요.
      </p>

      <label className="switch">
        <input type="checkbox" checked={reminderOn} onChange={toggleReminder} />
        <span>마지막 백업 뒤로 7일이 지나면 알려 주기</span>
      </label>

      {error && <p className="error">{error}</p>}

      {pending && (
        <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="restore-title">
          <div className="dialog">
            <h2 id="restore-title">백업 불러오기</h2>
            <p>
              {dateLabel(pending.exportedAt)} {timeLabel(pending.exportedAt)}에 받은 백업이에요.
            </p>
            <p className="hint">들어 있는 글: {countLabel(pending.items)}
            </p>
            {!confirmReplace ? (
              <>
                <div className="choice">
                  <button className="primary" onClick={() => restore("merge")}>
                    기존 글에 합치기
                  </button>
                  <span className="hint">같은 글이 있으면 더 최근에 고친 쪽을 남겨요.</span>
                </div>
                <div className="choice">
                  <button onClick={() => setConfirmReplace(true)}>전부 바꾸기</button>
                  <span className="hint">이 브라우저의 글을 지우고 백업으로 바꿔요.</span>
                </div>
                <button className="text" onClick={() => setPending(null)}>
                  그만두기
                </button>
              </>
            ) : (
              <>
                <p className="error">
                  이 브라우저에 있는 글이 모두 지워지고 백업의 글로 바뀌어요. 지워진 글은 되돌릴 수
                  없어요. 지금 있는 글: {countLabel(items)}
                </p>
                <div className="row">
                  <button className="danger" onClick={() => restore("replace")}>
                    지우고 바꾸기
                  </button>
                  <button onClick={() => setConfirmReplace(false)}>돌아가기</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
