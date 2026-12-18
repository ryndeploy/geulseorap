"use client";

import { useState } from "react";
import {
  daysLeft,
  emptyTrash,
  KIND_LABEL,
  purgeItem,
  restoreItem,
  StorageError,
  trashedItems,
  type Item,
} from "@/lib/storage";
import { dateLabel, quoted } from "../components/format";
import { useSettings } from "../components/Settings";
import { useStorage } from "../components/StorageContext";
import { useNow } from "../components/useNow";

type Ask = { kind: "one"; item: Item } | { kind: "all" };

export function TrashView() {
  const { items, refresh, say, loaded } = useStorage();
  const { settings } = useSettings();
  const now = useNow();
  const [ask, setAsk] = useState<Ask | null>(null);
  const list = trashedItems(items);
  const byId = new Map(items.map((i) => [i.id, i]));

  const name = (i: Item) => {
    if (i.kind === "chapter") {
      const w = byId.get(i.workId);
      return `${w?.title || "제목 없는 작품"} · ${i.title || "제목 없는 화"}`;
    }
    return i.title || (i.kind === "long" ? "제목 없는 작품" : "제목 없음");
  };

  const restore = async (i: Item) => {
    try {
      await restoreItem(i.id);
      await refresh();
      say(`${quoted(name(i), "을/를")} 되살렸어요.`);
    } catch (e) {
      say(e instanceof StorageError ? e.message : "되살리지 못했어요.");
    }
  };

  const confirm = async () => {
    if (!ask) return;
    if (ask.kind === "one") {
      await purgeItem(ask.item.id);
      say(`${quoted(name(ask.item), "을/를")} 영구 삭제했어요.`);
    } else {
      const n = await emptyTrash();
      say(`휴지통에서 ${n}개를 영구 삭제했어요.`);
    }
    setAsk(null);
    await refresh();
  };

  return (
    <main className="page">
      <div className="page-head">
        <h1>휴지통</h1>
        {list.length > 0 && (
          <button className="danger-outline" onClick={() => setAsk({ kind: "all" })}>
            휴지통 비우기
          </button>
        )}
      </div>
      <p className="lead">
        버린 글은 여기서 되살릴 수 있어요.
        {settings.trashAutoEmpty
          ? ` 휴지통에 30일 넘게 있던 글은 저절로 지워져요.`
          : " 저절로 지우기는 꺼져 있어요."}
      </p>

      {loaded && list.length === 0 ? (
        <section className="card">
          <p className="hint">휴지통이 비어 있어요.</p>
        </section>
      ) : (
        <section className="card">
          <ul className="recent">
            {list.map((i) => (
              <li key={i.id} className="trash-row">
                <span className={`kind kind-${i.kind === "chapter" ? "long" : i.kind}`}>
                  {i.kind === "chapter" ? "장편의 화" : KIND_LABEL[i.kind]}
                </span>
                <span className="recent-main">
                  <span className="recent-title">{name(i)}</span>
                  <span className="recent-where">
                    {dateLabel(i.trashedAt!)}에 버림
                    {settings.trashAutoEmpty && now ? ` · ${daysLeft(i.trashedAt!, now)}일 뒤 지워져요` : ""}
                    {i.kind === "long" ? " · 안의 화도 같이 있어요" : ""}
                  </span>
                </span>
                <span className="row">
                  <button className="small" onClick={() => restore(i)}>
                    되살리기
                  </button>
                  <button className="small danger-outline" onClick={() => setAsk({ kind: "one", item: i })}>
                    영구 삭제
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {ask && (
        <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="purge-title">
          <div className="dialog">
            <h2 id="purge-title">{ask.kind === "all" ? "휴지통을 비울까요?" : "영구 삭제할까요?"}</h2>
            <p>
              {ask.kind === "all"
                ? `휴지통에 있는 ${list.length}개가 모두 지워져요.`
                : `${quoted(name(ask.item), "이/가")} 지워져요.`}{" "}
              {(ask.kind === "all" || ask.item.kind === "long") && "장편 작품은 안의 화와 버전 기록도 같이 지워져요. "}
              지운 글은 되돌릴 수 없어요.
            </p>
            <div className="row">
              <button className="danger" onClick={confirm}>
                영구 삭제
              </button>
              <button onClick={() => setAsk(null)}>그만두기</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
