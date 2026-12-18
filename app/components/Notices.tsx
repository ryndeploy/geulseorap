"use client";

import { useEffect, useState } from "react";
import { getMeta, maybePrivateWindow, setMeta } from "@/lib/storage";

export const NOTICE_EVENT = "geulseorap:show-notice";

// 처음 들어올 때 한 번만 뜨는 안내 창
export function FirstVisitNotice() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    getMeta<boolean>("noticeSeen").then((seen) => setOpen(!seen));
    // 설정에서 "처음 안내 다시 보기"를 누르면 다시 열려요.
    const show = () => setOpen(true);
    window.addEventListener(NOTICE_EVENT, show);
    return () => window.removeEventListener(NOTICE_EVENT, show);
  }, []);

  if (!open) return null;

  const close = async () => {
    await setMeta("noticeSeen", true);
    setOpen(false);
  };

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="notice-title">
      <div className="dialog">
        <h2 id="notice-title">글은 이 브라우저에 저장돼요</h2>
        <p>
          글서랍은 글을 이 브라우저에만 저장해요. 다른 기기나 브라우저에서 이어 쓰려면 백업
          파일로 내보내서 가져가 주세요.
        </p>
        <ul className="fine">
          <li>로그인은 없고, 글이 서버로 가지 않아요.</li>
          <li>브라우저의 방문 기록이나 사이트 데이터를 지우면 글도 지워져요.</li>
          <li>시크릿 창에서는 창을 닫으면 글이 사라져요.</li>
        </ul>
        <button className="primary" onClick={close} autoFocus>
          알겠어요
        </button>
      </div>
    </div>
  );
}

// 시크릿 창으로 짐작될 때 띄우는 경고
export function PrivateWindowWarning() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    maybePrivateWindow().then(setShow);
  }, []);

  if (!show) return null;

  return (
    <div className="banner warn" role="status">
      <strong>시크릿 창 같아요.</strong> 이 창을 닫으면 여기서 쓴 글이 사라질 수 있어요. 남기려면
      닫기 전에 전체 백업을 받아 주세요.
    </div>
  );
}

const WEEK = 7 * 24 * 60 * 60 * 1000;

// 마지막 백업 뒤로 7일이 지나면 홈 위에 띄우는 알림
export function BackupReminder({
  lastBackupAt,
  hasItems,
  onBackup,
}: {
  lastBackupAt: number | null;
  hasItems: boolean;
  onBackup: () => void;
}) {
  const [state, setState] = useState<{
    on: boolean;
    firstSaveAt: number | null;
    now: number;
  } | null>(null);

  useEffect(() => {
    Promise.all([getMeta<boolean>("reminderOff"), getMeta<number>("firstSaveAt")]).then(
      ([off, first]) => setState({ on: !off, firstSaveAt: first ?? null, now: Date.now() }),
    );
  }, [lastBackupAt]);

  if (!state || !state.on || !hasItems) return null;

  const since = lastBackupAt ?? state.firstSaveAt;
  if (!since || state.now - since < WEEK) return null;

  const days = Math.floor((state.now - since) / (24 * 60 * 60 * 1000));
  const text = lastBackupAt
    ? `마지막 백업이 ${days}일 전이에요.`
    : `글을 쓰기 시작한 지 ${days}일이 지났는데 아직 백업이 없어요.`;

  return (
    <div className="banner" role="status">
      <span>{text}</span>
      <button className="primary small" onClick={onBackup}>
        전체 백업 받기
      </button>
    </div>
  );
}
