"use client";

import { KIND_LABEL, type Item } from "@/lib/storage";
import { dateLabel, timeLabel } from "./useDrawer";

export function SavedList({ items, onOpen }: { items: Item[]; onOpen: (item: Item) => void }) {
  return (
    <section className="card">
      <div className="card-head">
        <h2>이 브라우저에 저장된 글</h2>
        <span className="count">{items.length}개</span>
      </div>
      {items.length === 0 ? (
        <p className="hint">아직 저장된 글이 없어요.</p>
      ) : (
        <ul className="saved-list">
          {items.map((item) => (
            <li key={item.id}>
              <button className="saved-item" onClick={() => onOpen(item)}>
                <span className="tag">{KIND_LABEL[item.kind]}</span>
                <span className="saved-title">{item.title.trim() || "제목 없음"}</span>
                <span className="saved-time">
                  {dateLabel(item.updatedAt)} {timeLabel(item.updatedAt)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
