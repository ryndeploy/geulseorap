"use client";

import Link from "next/link";
import { NOTICE_EVENT } from "../components/Notices";
import { AUTOSAVE_LABEL, type AutosaveMode, FONT_PT_MAX, FONT_PT_MIN, useSettings } from "../components/Settings";
import { StorageSettings } from "../components/StorageSettings";
import { useStorage } from "../components/StorageContext";
import { ThemePicker } from "../components/ThemePicker";
import { setMeta, TRASH_DAYS } from "@/lib/storage";

const AUTOSAVE_ORDER: AutosaveMode[] = ["pause", "30", "60", "300", "off"];

export function SettingsView() {
  const { settings, update } = useSettings();
  const { items, lastBackupAt, backup, refresh, say, trashCount } = useStorage();

  return (
    <main className="page">
      <h1>설정</h1>

      <section className="card">
        <h2>화면</h2>
        <div className="setting-row">
          <span>테마</span>
          <ThemePicker />
        </div>
      </section>

      <section className="card">
        <h2>쓰기</h2>
        <div className="setting-row">
          <label htmlFor="font-size">기본 글자 크기</label>
          <div className="row">
            <input
              id="font-size"
              type="range"
              min={FONT_PT_MIN}
              max={FONT_PT_MAX}
              step={1}
              value={settings.fontPt}
              onChange={(e) => update({ fontPt: Number(e.target.value) })}
            />
            <span className="value">{settings.fontPt}pt</span>
          </div>
        </div>
        <p className="preview" style={{ fontSize: `${settings.fontPt}pt` }}>
          밤바다에 고래가 떠올랐다. 그날 밤 마을 사람들은 아무도 잠들지 못했다.
        </p>
        <div className="setting-row">
          <label htmlFor="autosave">자동 저장</label>
          <select
            id="autosave"
            value={settings.autosave}
            onChange={(e) => update({ autosave: e.target.value as AutosaveMode })}
          >
            {AUTOSAVE_ORDER.map((k) => (
              <option key={k} value={k}>
                {AUTOSAVE_LABEL[k]}
              </option>
            ))}
          </select>
        </div>
        <label className="switch">
          <input
            type="checkbox"
            checked={settings.countSpaces}
            onChange={(e) => update({ countSpaces: e.target.checked })}
          />
          <span>글자 수에 띄어쓰기 넣기</span>
        </label>
        <p className="hint">
          자동 저장을 끄면 저장 버튼이나 Ctrl+S로 저장해요. 저장하지 않고 나가려 하면 물어봐요.
        </p>
      </section>

      <StorageSettings
        items={items}
        lastBackupAt={lastBackupAt}
        onBackup={backup}
        onRestored={async (m) => {
          await refresh();
          say(m);
        }}
      />

      <section className="card">
        <div className="card-head">
          <h2>휴지통</h2>
          <Link href="/trash/" className="small-link">
            휴지통 열기 ({trashCount}개)
          </Link>
        </div>
        <label className="switch">
          <input
            type="checkbox"
            checked={settings.trashAutoEmpty}
            onChange={(e) => update({ trashAutoEmpty: e.target.checked })}
          />
          <span>휴지통에 {TRASH_DAYS}일 넘게 있던 글은 저절로 지우기</span>
        </label>
      </section>

      <section className="card">
        <h2>기타</h2>
        <div className="row">
          <button
            onClick={async () => {
              await setMeta("noticeSeen", false);
              window.dispatchEvent(new Event(NOTICE_EVENT));
            }}
          >
            처음 안내 다시 보기
          </button>
        </div>
        <p className="hint">설정은 이 브라우저에만 저장되고, 백업 파일에는 글만 들어가요.</p>
      </section>
    </main>
  );
}
