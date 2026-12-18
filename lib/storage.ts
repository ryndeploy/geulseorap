// 글서랍 저장소: 글은 이 브라우저 안(IndexedDB)에만 저장돼요.
// 서버로 보내는 것은 없어요.

export type Kind = "long" | "short" | "ssul" | "memo";

export type Item = {
  id: string;
  kind: Kind;
  title: string;
  body: string;
  createdAt: number;
  updatedAt: number;
};

export type Version = {
  id: string;
  itemId: string;
  body: string;
  savedAt: number;
};

export type Backup = {
  app: "geulseorap";
  format: 1;
  exportedAt: number;
  items: Item[];
  versions: Version[];
};

const DB_NAME = "geulseorap";
const DB_VERSION = 1;
const MAX_VERSIONS_PER_ITEM = 30;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("items")) {
        db.createObjectStore("items", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("versions")) {
        const v = db.createObjectStore("versions", { keyPath: "id" });
        v.createIndex("itemId", "itemId");
      }
      if (!db.objectStoreNames.contains("meta")) {
        db.createObjectStore("meta");
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function result<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

// ---- 글 ----

export async function getAllItems(): Promise<Item[]> {
  const db = await openDb();
  const items = await result(db.transaction("items").objectStore("items").getAll());
  return (items as Item[]).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getItem(id: string): Promise<Item | undefined> {
  const db = await openDb();
  return (await result(db.transaction("items").objectStore("items").get(id))) as Item | undefined;
}

// 글을 저장하고, 본문이 바뀌었으면 버전 기록도 하나 남겨요.
export async function saveItem(item: Item): Promise<Item> {
  const db = await openDb();
  const before = await getItem(item.id);
  const saved = { ...item, updatedAt: Date.now() };
  const tx = db.transaction(["items", "versions"], "readwrite");
  tx.objectStore("items").put(saved);
  if (!before || before.body !== saved.body) {
    tx.objectStore("versions").put({
      id: newId(),
      itemId: saved.id,
      body: saved.body,
      savedAt: saved.updatedAt,
    } satisfies Version);
  }
  await done(tx);
  await trimVersions(saved.id);
  await markFirstSave();
  return saved;
}

async function trimVersions(itemId: string) {
  const db = await openDb();
  const tx = db.transaction("versions", "readwrite");
  const store = tx.objectStore("versions");
  const list = (await result(store.index("itemId").getAll(itemId))) as Version[];
  list.sort((a, b) => b.savedAt - a.savedAt);
  for (const old of list.slice(MAX_VERSIONS_PER_ITEM)) store.delete(old.id);
  await done(tx);
}

export async function getVersions(itemId: string): Promise<Version[]> {
  const db = await openDb();
  const list = (await result(
    db.transaction("versions").objectStore("versions").index("itemId").getAll(itemId),
  )) as Version[];
  return list.sort((a, b) => b.savedAt - a.savedAt);
}

// ---- 설정과 기록(meta) ----

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  return (await result(db.transaction("meta").objectStore("meta").get(key))) as T | undefined;
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  const tx = db.transaction("meta", "readwrite");
  tx.objectStore("meta").put(value, key);
  await done(tx);
}

// 처음 저장할 때 브라우저에 "이 사이트 데이터는 지우지 말아 달라"고 요청해요.
async function markFirstSave() {
  const first = await getMeta<number>("firstSaveAt");
  if (first) return;
  await setMeta("firstSaveAt", Date.now());
  await requestPersist();
}

export async function requestPersist(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  try {
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function isPersisted(): Promise<boolean> {
  try {
    return (await navigator.storage?.persisted?.()) ?? false;
  } catch {
    return false;
  }
}

export async function getUsage(): Promise<{ used: number; quota: number } | null> {
  if (!navigator.storage?.estimate) return null;
  try {
    const e = await navigator.storage.estimate();
    return { used: e.usage ?? 0, quota: e.quota ?? 0 };
  } catch {
    return null;
  }
}

// 시크릿 창은 쓸 수 있는 공간이 아주 작게 잡히는 경우가 많아서, 그걸로 짐작해요.
// 확실한 방법은 없어서 짐작일 뿐이에요.
export async function maybePrivateWindow(): Promise<boolean> {
  const usage = await getUsage();
  if (!usage || !usage.quota) return false;
  return usage.quota < 200 * 1024 * 1024;
}

// ---- 백업 ----

export async function makeBackup(): Promise<Backup> {
  const db = await openDb();
  const tx = db.transaction(["items", "versions"]);
  const items = (await result(tx.objectStore("items").getAll())) as Item[];
  const versions = (await result(tx.objectStore("versions").getAll())) as Version[];
  return { app: "geulseorap", format: 1, exportedAt: Date.now(), items, versions };
}

export async function downloadBackup(): Promise<number> {
  const backup = await makeBackup();
  const blob = new Blob([JSON.stringify(backup)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const d = new Date(backup.exportedAt);
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  a.href = url;
  a.download = `글서랍-백업-${stamp}.geulseorap.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  await setMeta("lastBackupAt", backup.exportedAt);
  return backup.items.length;
}

export class BackupError extends Error {}

export function readBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError("글서랍 백업 파일이 아니에요.");
  }
  const b = data as Partial<Backup>;
  if (b?.app !== "geulseorap" || !Array.isArray(b.items) || !Array.isArray(b.versions)) {
    throw new BackupError("글서랍 백업 파일이 아니에요.");
  }
  if (b.format !== 1) {
    throw new BackupError("이 백업 파일은 더 새로운 글서랍에서 만들어져서 열 수 없어요.");
  }
  return b as Backup;
}

// merge: 기존 글에 합치기. 같은 글이 있으면 더 최근에 고친 쪽을 남겨요.
// replace: 이 브라우저의 글을 전부 지우고 백업으로 바꿔요.
export async function restoreBackup(backup: Backup, mode: "merge" | "replace") {
  const db = await openDb();
  const current = new Map((await getAllItems()).map((i) => [i.id, i]));
  const tx = db.transaction(["items", "versions"], "readwrite");
  const items = tx.objectStore("items");
  const versions = tx.objectStore("versions");
  if (mode === "replace") {
    items.clear();
    versions.clear();
  }
  let added = 0;
  for (const item of backup.items) {
    const mine = mode === "merge" ? current.get(item.id) : undefined;
    if (!mine || item.updatedAt > mine.updatedAt) {
      items.put(item);
      added++;
    }
  }
  for (const v of backup.versions) versions.put(v);
  await done(tx);
  return added;
}

export const KIND_LABEL: Record<Kind, string> = {
  long: "장편",
  short: "단편",
  ssul: "썰",
  memo: "메모",
};
