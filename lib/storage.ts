// 글서랍 저장소: 글은 이 브라우저 안(IndexedDB)에만 저장돼요.
// 서버로 보내는 것은 없어요.

// 장편은 "작품" 하나에 여러 "부"가 있고, 부마다 "화"가 순서대로 들어가요.
// 화는 따로 저장해서 화마다 버전 기록이 남아요.
// 단편, 썰, 메모는 글 하나가 그대로 한 칸이에요.
export type Kind = "long" | "chapter" | "short" | "ssul" | "memo";
export type PieceKind = "short" | "ssul" | "memo";

type Base = {
  id: string;
  title: string;
  body: string; // 작품이면 작품 소개, 나머지는 본문(글자만, 목록 미리보기와 글자 수에 써요)
  doc?: string; // 에디터 본문(굵게, 정렬 같은 꾸밈까지 담은 HTML). 없으면 body를 그대로 열어요.
  note?: string; // 쓰기 화면 옆 메모 칸에 적은 것
  trashedAt?: number; // 휴지통에 넣은 때. 없으면 휴지통에 없는 글
  createdAt: number;
  updatedAt: number;
};

export type Part = { id: string; title: string; chapterIds: string[] };

export type Work = Base & { kind: "long"; parts: Part[]; lastChapterId?: string };
// 화만 따로 버리면, 되살릴 때 돌아갈 자리(부와 순서)를 기억해 둬요.
export type Chapter = Base & {
  kind: "chapter";
  workId: string;
  trashedFrom?: { partId: string; index: number };
};
// 메모는 작품에 붙여 둘 수 있어요(attachedTo = 작품 id).
export type Piece = Base & { kind: PieceKind; tags: string[]; attachedTo?: string };
export type Item = Work | Chapter | Piece;

export type Version = {
  id: string;
  itemId: string;
  body: string;
  doc?: string;
  savedAt: number; // 이 버전에 마지막으로 저장한 때
  startedAt?: number; // 이 버전을 처음 남긴 때(10분 묶음의 시작)
  label?: string; // "되돌리기 전 글"처럼 따로 붙인 이름
};

export const BACKUP_FORMAT = 2;

export type Backup = {
  app: "geulseorap";
  format: typeof BACKUP_FORMAT;
  exportedAt: number;
  items: Item[];
  versions: Version[];
};

export class StorageError extends Error {}

export const TRASH_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

const DB_NAME = "geulseorap";
const DB_VERSION = 1;
const MAX_VERSIONS_PER_ITEM = 30;
// 쓰는 동안은 10분마다 버전을 하나씩 남겨요. 그 사이에 저장하면 가장 최근 버전을 고쳐 써요.
export const VERSION_GAP = 10 * 60 * 1000;
const SCHEMA = 2; // 글 담는 구조의 판. 2부터 장편이 작품, 부, 화로 나뉘어요.

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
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
    req.onerror = () => reject(req.error);
  })
    .then(async (db) => {
      await upgradeStored(db);
      return db;
    })
    .catch((e) => {
      dbPromise = null;
      throw e;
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

// ---- 예전 구조를 새 구조로 ----

// 1단계까지는 장편도 글 하나에 본문 하나였어요. 그런 글은
// "1부" 안의 "1화"로 옮기고, 버전 기록도 그 화로 옮겨요.
// 화의 id를 작품 id에서 만들어서, 같은 예전 백업을 두 번 불러와도 화가 겹치지 않아요.
export function upgradeItems(
  rawItems: unknown[],
  rawVersions: unknown[],
): { items: Item[]; versions: Version[] } {
  const items: Item[] = [];
  const moved = new Map<string, string>();
  for (const raw of rawItems) {
    const it = raw as Record<string, unknown>;
    if (!it || typeof it.id !== "string") continue;
    const base = {
      id: it.id,
      title: typeof it.title === "string" ? it.title : "",
      body: typeof it.body === "string" ? it.body : "",
      ...(typeof it.note === "string" ? { note: it.note } : {}),
      ...(typeof it.trashedAt === "number" ? { trashedAt: it.trashedAt } : {}),
      createdAt: typeof it.createdAt === "number" ? it.createdAt : Date.now(),
      updatedAt: typeof it.updatedAt === "number" ? it.updatedAt : Date.now(),
    };
    if (it.kind === "long") {
      if (Array.isArray(it.parts)) {
        items.push({ ...base, kind: "long", parts: it.parts as Part[], ...(typeof it.lastChapterId === "string" ? { lastChapterId: it.lastChapterId } : {}) });
        continue;
      }
      const chapterId = `${base.id}-1`;
      items.push({
        ...base,
        kind: "long",
        body: "",
        parts: [{ id: `${base.id}-p1`, title: "1부", chapterIds: [chapterId] }],
        lastChapterId: chapterId,
      });
      items.push({ ...base, id: chapterId, kind: "chapter", workId: base.id, title: "1화" });
      moved.set(base.id, chapterId);
    } else if (it.kind === "chapter" && typeof it.workId === "string") {
      const from = it.trashedFrom as Chapter["trashedFrom"];
      items.push({
        ...base,
        kind: "chapter",
        workId: it.workId,
        ...(from && typeof from.partId === "string" ? { trashedFrom: from } : {}),
      });
    } else {
      const kind: PieceKind = it.kind === "short" || it.kind === "ssul" ? it.kind : "memo";
      const tags = Array.isArray(it.tags) ? it.tags.filter((t): t is string => typeof t === "string") : [];
      items.push({ ...base, kind, tags });
    }
  }
  const versions: Version[] = [];
  for (const raw of rawVersions) {
    const v = raw as Version;
    if (!v || typeof v.id !== "string" || typeof v.itemId !== "string") continue;
    versions.push({ ...v, itemId: moved.get(v.itemId) ?? v.itemId });
  }
  return { items, versions };
}

// 작품의 부 목록과 실제 화가 어긋나 있으면 맞춰요.
// (백업을 합칠 때 한쪽에만 있는 화가 생길 수 있어서요.)
export function repairWorks(items: Item[]): Item[] {
  const out = items.map((i) => (i.kind === "long" ? { ...i, parts: i.parts.map((p) => ({ ...p, chapterIds: [...p.chapterIds] })) } : i));
  const works = new Map(out.filter((i): i is Work => i.kind === "long").map((w) => [w.id, w]));
  const chapters = out.filter((i): i is Chapter => i.kind === "chapter");
  // 따로 휴지통에 간 화는 부 목록 밖에 있어야 해요.
  const chapterIds = new Set(chapters.filter((c) => !c.trashedFrom).map((c) => c.id));
  for (const w of works.values()) {
    const seen = new Set<string>();
    for (const p of w.parts) {
      p.chapterIds = p.chapterIds.filter((id) => chapterIds.has(id) && !seen.has(id) && seen.add(id));
    }
    if (w.parts.length === 0) w.parts.push({ id: newId(), title: "1부", chapterIds: [] });
  }
  for (const c of chapters) {
    if (c.trashedFrom && works.has(c.workId)) continue;
    let w = works.get(c.workId);
    if (!w) {
      w = {
        id: c.workId,
        kind: "long",
        title: "되찾은 작품",
        body: "",
        parts: [{ id: newId(), title: "1부", chapterIds: [] }],
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      };
      works.set(w.id, w);
      out.push(w);
    }
    if (c.trashedFrom) continue;
    if (!w.parts.some((p) => p.chapterIds.includes(c.id))) {
      w.parts[w.parts.length - 1].chapterIds.push(c.id);
    }
  }
  return out;
}

async function upgradeStored(db: IDBDatabase) {
  const schema = (await result(db.transaction("meta").objectStore("meta").get("schema"))) as number | undefined;
  if (schema === SCHEMA) return;
  const read = db.transaction(["items", "versions"]);
  const rawItems = await result(read.objectStore("items").getAll());
  const rawVersions = await result(read.objectStore("versions").getAll());
  const { items, versions } = upgradeItems(rawItems, rawVersions);
  const tx = db.transaction(["items", "versions", "meta"], "readwrite");
  tx.objectStore("items").clear();
  tx.objectStore("versions").clear();
  for (const it of repairWorks(items)) tx.objectStore("items").put(it);
  for (const v of versions) tx.objectStore("versions").put(v);
  tx.objectStore("meta").put(SCHEMA, "schema");
  await done(tx);
}

// ---- 글 읽기 ----

export async function getAllItems(): Promise<Item[]> {
  const db = await openDb();
  const items = await result(db.transaction("items").objectStore("items").getAll());
  return (items as Item[]).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getItem(id: string): Promise<Item | undefined> {
  const db = await openDb();
  return (await result(db.transaction("items").objectStore("items").get(id))) as Item | undefined;
}

async function getWork(workId: string): Promise<Work> {
  const w = await getItem(workId);
  if (!w || w.kind !== "long") throw new StorageError("작품을 찾지 못했어요.");
  return w;
}

// 작품의 화를 부 순서, 화 순서대로 돌려줘요.
export function chaptersOf(work: Work, all: Item[]): { part: Part; chapters: Chapter[] }[] {
  const byId = new Map(all.filter((i): i is Chapter => i.kind === "chapter").map((c) => [c.id, c]));
  return work.parts.map((part) => ({
    part,
    chapters: part.chapterIds
      .map((id) => byId.get(id))
      .filter((c): c is Chapter => !!c && !c.trashedAt),
  }));
}

export async function getChapters(workId: string) {
  return chaptersOf(await getWork(workId), await getAllItems());
}

// 목록에 보이는 글(작품, 단편, 썰, 메모). 화는 작품 안에서만 보여요.
export function topItems(all: Item[]): Exclude<Item, Chapter>[] {
  return all.filter((i): i is Exclude<Item, Chapter> => i.kind !== "chapter" && !i.trashedAt);
}

// ---- 글 저장 ----

// 글을 저장하고, 본문이 바뀌었으면 버전 기록도 하나 남겨요.
// 화를 저장하면 그 작품도 "최근에 쓴 글"이 되고, 마지막으로 쓴 화를 기억해요.
export async function saveItem<T extends Item>(item: T): Promise<T> {
  const db = await openDb();
  const before = await getItem(item.id);
  const saved = { ...item, updatedAt: Date.now() };
  const work = saved.kind === "chapter" ? await getItem(saved.workId) : undefined;
  const changed = !before || before.body !== saved.body || (before.doc ?? "") !== (saved.doc ?? "");
  const latest = changed ? (await getVersions(saved.id))[0] : undefined;
  const tx = db.transaction(["items", "versions"], "readwrite");
  tx.objectStore("items").put(saved);
  if (work && work.kind === "long") {
    tx.objectStore("items").put({ ...work, updatedAt: saved.updatedAt, lastChapterId: saved.id });
  }
  if (changed) {
    const start = latest ? (latest.startedAt ?? latest.savedAt) : 0;
    // 되돌리기로 따로 이름 붙인 기록은 덮어쓰지 않고 새 기록을 남겨요.
    const reuse = latest && !latest.label && saved.updatedAt - start < VERSION_GAP;
    tx.objectStore("versions").put({
      id: reuse ? latest.id : newId(),
      itemId: saved.id,
      body: saved.body,
      ...(saved.doc ? { doc: saved.doc } : {}),
      savedAt: saved.updatedAt,
      startedAt: reuse ? start : saved.updatedAt,
    } satisfies Version);
  }
  await done(tx);
  await trimVersions(saved.id);
  await markFirstSave();
  return saved;
}

async function putQuiet(...list: Item[]) {
  const db = await openDb();
  const tx = db.transaction("items", "readwrite");
  for (const it of list) tx.objectStore("items").put(it);
  await done(tx);
}

function blank(title: string) {
  const now = Date.now();
  return { id: newId(), title, body: "", createdAt: now, updatedAt: now };
}

// 새 작품은 "1부"와 빈 "1화"를 하나 넣어서 만들어요. 바로 쓰기 시작할 수 있게요.
export async function createWork(title: string): Promise<{ work: Work; chapter: Chapter }> {
  const w = blank(title.trim() || "제목 없는 작품");
  const chapter: Chapter = { ...blank("1화"), kind: "chapter", workId: w.id };
  const work: Work = {
    ...w,
    kind: "long",
    parts: [{ id: newId(), title: "1부", chapterIds: [chapter.id] }],
    lastChapterId: chapter.id,
  };
  await putQuiet(work, chapter);
  await markFirstSave();
  return { work, chapter };
}

export async function createPiece(kind: PieceKind, title: string): Promise<Piece> {
  const piece: Piece = { ...blank(title.trim() || "제목 없음"), kind, tags: [] };
  await putQuiet(piece);
  await markFirstSave();
  return piece;
}

export async function addPart(workId: string, title?: string): Promise<Part> {
  const work = await getWork(workId);
  const part: Part = { id: newId(), title: title?.trim() || `${work.parts.length + 1}부`, chapterIds: [] };
  await putQuiet({ ...work, parts: [...work.parts, part], updatedAt: Date.now() });
  return part;
}

export async function renamePart(workId: string, partId: string, title: string) {
  const work = await getWork(workId);
  const parts = work.parts.map((p) => (p.id === partId ? { ...p, title: title.trim() || p.title } : p));
  await putQuiet({ ...work, parts, updatedAt: Date.now() });
}

// 화가 남아 있는 부는 지우지 않아요. 글이 같이 사라지지 않게요.
export async function deletePart(workId: string, partId: string) {
  const work = await getWork(workId);
  const part = work.parts.find((p) => p.id === partId);
  if (!part) return;
  if (part.chapterIds.length > 0) {
    throw new StorageError("화가 남아 있는 부는 지울 수 없어요. 화를 다른 부로 옮기거나 지운 뒤에 지워 주세요.");
  }
  if (work.parts.length === 1) throw new StorageError("작품에는 부가 하나는 있어야 해요.");
  await putQuiet({ ...work, parts: work.parts.filter((p) => p.id !== partId), updatedAt: Date.now() });
}

// 옆 메모 칸만 고쳐요. 본문이 아니라서 버전 기록은 남기지 않아요.
export async function updateNote(id: string, note: string) {
  const item = await getItem(id);
  if (!item) throw new StorageError("글을 찾지 못했어요.");
  const next = { ...item, updatedAt: Date.now() };
  if (note.trim()) next.note = note;
  else delete next.note;
  await putQuiet(next);
}

// 부 맨 뒤에 새 화를 붙여요. 이름을 안 주면 작품 전체에서 몇 번째 화인지로 이름을 지어요.
export async function addChapter(workId: string, partId: string, title?: string): Promise<Chapter> {
  const work = await getWork(workId);
  const total = work.parts.reduce((n, p) => n + p.chapterIds.length, 0);
  const chapter: Chapter = { ...blank(title?.trim() || `${total + 1}화`), kind: "chapter", workId };
  const parts = work.parts.map((p) => (p.id === partId ? { ...p, chapterIds: [...p.chapterIds, chapter.id] } : p));
  if (!parts.some((p) => p.chapterIds.includes(chapter.id))) throw new StorageError("부를 찾지 못했어요.");
  await putQuiet(chapter, { ...work, parts, updatedAt: chapter.updatedAt });
  return chapter;
}

// 화를 다른 자리로 옮겨요. 같은 부 안에서 순서를 바꿀 때도 써요.
export async function moveChapter(workId: string, chapterId: string, toPartId: string, toIndex: number) {
  const work = await getWork(workId);
  if (!work.parts.some((p) => p.id === toPartId)) throw new StorageError("부를 찾지 못했어요.");
  const parts = work.parts.map((p) => ({ ...p, chapterIds: p.chapterIds.filter((id) => id !== chapterId) }));
  const target = parts.find((p) => p.id === toPartId)!;
  const at = Math.max(0, Math.min(toIndex, target.chapterIds.length));
  target.chapterIds.splice(at, 0, chapterId);
  await putQuiet({ ...work, parts, updatedAt: Date.now() });
}

// 부의 순서를 바꿔요.
export async function movePart(workId: string, partId: string, toIndex: number) {
  const work = await getWork(workId);
  const part = work.parts.find((p) => p.id === partId);
  if (!part) throw new StorageError("부를 찾지 못했어요.");
  const parts = work.parts.filter((p) => p.id !== partId);
  parts.splice(Math.max(0, Math.min(toIndex, parts.length)), 0, part);
  await putQuiet({ ...work, parts, updatedAt: Date.now() });
}

// 태그는 앞뒤 빈칸과 #을 떼고, 겹치는 것은 하나만 남겨요.
export function cleanTags(tags: string[]): string[] {
  const out: string[] = [];
  for (const t of tags) {
    const v = t.trim().replace(/^#+/, "").trim();
    if (v && !out.includes(v)) out.push(v.slice(0, 30));
  }
  return out.slice(0, 20);
}

// 썰이나 메모를 단편으로(또는 다른 종류로) 바꿔요. 같은 글 그대로라서 버전 기록도 그대로예요.
export async function changePieceKind(id: string, kind: PieceKind) {
  const item = await getItem(id);
  if (!item || (item.kind !== "short" && item.kind !== "ssul" && item.kind !== "memo")) {
    throw new StorageError("글을 찾지 못했어요.");
  }
  const next: Piece = { ...item, kind, updatedAt: Date.now() };
  if (kind !== "memo") delete next.attachedTo;
  await putQuiet(next);
}

// 썰(이나 단편, 메모)을 장편의 화로 옮겨요. workId를 안 주면 그 글 이름으로 새 작품을 만들어요.
// 같은 글을 화로 바꾸는 것이라 버전 기록도 그대로 따라가요. 돌려주는 값은 작품 id예요.
export async function pieceToChapter(id: string, workId?: string, partId?: string): Promise<string> {
  const item = await getItem(id);
  if (!item || (item.kind !== "short" && item.kind !== "ssul" && item.kind !== "memo")) {
    throw new StorageError("글을 찾지 못했어요.");
  }
  const now = Date.now();
  const chapter: Chapter = {
    id: item.id,
    kind: "chapter",
    title: item.title,
    body: item.body,
    note: item.note,
    createdAt: item.createdAt,
    updatedAt: now,
    workId: "",
  };
  if (!workId) {
    const w = blank(item.title || "제목 없는 작품");
    const work: Work = {
      ...w,
      kind: "long",
      parts: [{ id: newId(), title: "1부", chapterIds: [item.id] }],
      lastChapterId: item.id,
    };
    await putQuiet({ ...chapter, workId: work.id }, work);
    return work.id;
  }
  const work = await getWork(workId);
  if (work.trashedAt) throw new StorageError("휴지통에 있는 작품으로는 옮길 수 없어요.");
  const target = work.parts.find((p) => p.id === partId) ?? work.parts[work.parts.length - 1];
  const parts = work.parts.map((p) => (p.id === target.id ? { ...p, chapterIds: [...p.chapterIds, item.id] } : p));
  await putQuiet({ ...chapter, workId }, { ...work, parts, updatedAt: now });
  return workId;
}

// 메모를 작품에 붙이거나(workId) 떼요(undefined).
export async function attachMemo(id: string, workId?: string) {
  const item = await getItem(id);
  if (!item || item.kind !== "memo") throw new StorageError("메모를 찾지 못했어요.");
  const next: Piece = { ...item, updatedAt: Date.now() };
  if (workId) next.attachedTo = workId;
  else delete next.attachedTo;
  await putQuiet(next);
}

// 작품 이름, 작품 소개, 글 이름, 태그처럼 본문이 아닌 것을 고쳐요. 버전 기록은 안 남겨요.
export async function updateDetails(id: string, patch: { title?: string; body?: string; tags?: string[] }) {
  const item = await getItem(id);
  if (!item) throw new StorageError("글을 찾지 못했어요.");
  const next = { ...item, updatedAt: Date.now() } as Item;
  if (patch.title !== undefined) next.title = patch.title.trim() || item.title;
  if (patch.body !== undefined && item.kind === "long") next.body = patch.body;
  if (patch.tags !== undefined && "tags" in next) next.tags = cleanTags(patch.tags);
  await putQuiet(next);
}

// ---- 휴지통 ----

// 휴지통으로 버려요. 작품을 버리면 안의 화도 같이 가요(같은 시각으로 표시해서 같이 되살려요).
// 화만 버리면 부 목록에서 빼고, 돌아갈 자리를 기억해 둬요.
export async function trashItem(id: string) {
  const item = await getItem(id);
  if (!item || item.trashedAt) return;
  const now = Date.now();
  if (item.kind === "long") {
    const all = await getAllItems();
    const chapters = all.filter((i): i is Chapter => i.kind === "chapter" && i.workId === id && !i.trashedAt);
    await putQuiet({ ...item, trashedAt: now }, ...chapters.map((c) => ({ ...c, trashedAt: now })));
  } else if (item.kind === "chapter") {
    const work = await getItem(item.workId);
    if (work && work.kind === "long") {
      let from: Chapter["trashedFrom"] = undefined;
      const parts = work.parts.map((p) => {
        const index = p.chapterIds.indexOf(id);
        if (index >= 0) from = { partId: p.id, index };
        return { ...p, chapterIds: p.chapterIds.filter((c) => c !== id) };
      });
      await putQuiet(
        { ...item, trashedAt: now, trashedFrom: from ?? { partId: "", index: 0 } },
        { ...work, parts, lastChapterId: work.lastChapterId === id ? undefined : work.lastChapterId },
      );
    } else {
      await putQuiet({ ...item, trashedAt: now, trashedFrom: { partId: "", index: 0 } });
    }
  } else {
    await putQuiet({ ...item, trashedAt: now });
  }
}

// 휴지통에서 되살려요. 화는 원래 부의 원래 자리로, 그 부가 없으면 마지막 부 맨 뒤로 가요.
export async function restoreItem(id: string) {
  const item = await getItem(id);
  if (!item || !item.trashedAt) return;
  if (item.kind === "long") {
    const all = await getAllItems();
    const together = all.filter(
      (i): i is Chapter => i.kind === "chapter" && i.workId === id && i.trashedAt === item.trashedAt && !i.trashedFrom,
    );
    await putQuiet(strip(item), ...together.map((c) => strip(c)));
  } else if (item.kind === "chapter") {
    const work = await getItem(item.workId);
    if (!work || work.kind !== "long") throw new StorageError("이 화가 들어 있던 작품이 없어요.");
    if (work.trashedAt) throw new StorageError(`작품 "${work.title}"이 휴지통에 있어요. 작품을 먼저 되살려 주세요.`);
    const from = item.trashedFrom;
    const parts = work.parts.map((p) => ({ ...p, chapterIds: [...p.chapterIds] }));
    const target = parts.find((p) => p.id === from?.partId) ?? parts[parts.length - 1];
    const at = target.id === from?.partId ? Math.min(from.index, target.chapterIds.length) : target.chapterIds.length;
    target.chapterIds.splice(at, 0, id);
    const back = strip(item) as Chapter;
    delete back.trashedFrom;
    await putQuiet(back, { ...work, parts, updatedAt: Date.now() });
  } else {
    await putQuiet(strip(item));
  }
}

function strip<T extends Item>(item: T): T {
  const copy = { ...item };
  delete copy.trashedAt;
  return copy;
}

// 휴지통 화면에 보일 글. 작품과 같이 버려진 화는 작품 안에 들어 있어서 따로 안 보여요.
export function trashedItems(all: Item[]): Item[] {
  const works = new Map(all.filter((i): i is Work => i.kind === "long").map((w) => [w.id, w]));
  return all
    .filter((i) => {
      if (!i.trashedAt) return false;
      if (i.kind === "chapter" && !i.trashedFrom) {
        return works.get(i.workId)?.trashedAt !== i.trashedAt;
      }
      return true;
    })
    .sort((a, b) => (b.trashedAt ?? 0) - (a.trashedAt ?? 0));
}

export function daysLeft(trashedAt: number, now: number) {
  return Math.max(0, TRASH_DAYS - Math.floor((now - trashedAt) / DAY));
}

// 영구 삭제예요. 되돌릴 수 없어요. 작품이면 그 안의 화(따로 버린 화 포함)와 버전 기록도 지워요.
export async function purgeItem(id: string) {
  const item = await getItem(id);
  if (!item) return;
  const all = await getAllItems();
  const ids = item.kind === "long" ? [id, ...all.filter((i) => i.kind === "chapter" && i.workId === id).map((i) => i.id)] : [id];
  const work = item.kind === "chapter" ? await getItem(item.workId) : undefined;
  const db = await openDb();
  const index = db.transaction("versions").objectStore("versions").index("itemId");
  const versionKeys = (await Promise.all(ids.map((itemId) => result(index.getAllKeys(itemId))))).flat();
  const tx = db.transaction(["items", "versions"], "readwrite");
  for (const itemId of ids) tx.objectStore("items").delete(itemId);
  for (const k of versionKeys) tx.objectStore("versions").delete(k);
  if (work && work.kind === "long") {
    tx.objectStore("items").put({
      ...work,
      parts: work.parts.map((p) => ({ ...p, chapterIds: p.chapterIds.filter((c) => c !== id) })),
      lastChapterId: work.lastChapterId === id ? undefined : work.lastChapterId,
    });
  }
  await done(tx);
}

// 휴지통 비우기. olderThanDays를 주면 그보다 오래된 것만 지워요. 지운 개수를 돌려줘요.
export async function emptyTrash(olderThanDays?: number): Promise<number> {
  const all = await getAllItems();
  const cut = olderThanDays === undefined ? Infinity : Date.now() - olderThanDays * DAY;
  const list = trashedItems(all).filter((i) => (i.trashedAt ?? 0) <= cut);
  for (const i of list) await purgeItem(i.id);
  return list.length;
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

// 예전 기록으로 되돌려요. 지금 글은 "되돌리기 전 글"로 기록에 따로 남겨서 언제든 다시 돌아올 수 있어요.
export async function restoreVersion<T extends Item>(itemId: string, versionId: string): Promise<T> {
  const item = (await getItem(itemId)) as T | undefined;
  const v = (await getVersions(itemId)).find((x) => x.id === versionId);
  if (!item || !v) throw new StorageError("기록을 찾지 못했어요.");
  const now = Date.now();
  const next = { ...item, body: v.body, updatedAt: now + 1 } as T;
  if (v.doc) next.doc = v.doc;
  else delete next.doc;
  // 지금 글이 이미 맨 위 기록과 같으면 그 기록에 이름만 붙이고, 아니면 새로 남겨요.
  const latest = (await getVersions(itemId))[0];
  const sameAsLatest = !!latest && latest.body === item.body && (latest.doc ?? "") === (item.doc ?? "");
  const db = await openDb();
  const tx = db.transaction(["items", "versions"], "readwrite");
  tx.objectStore("versions").put(
    sameAsLatest
      ? { ...latest, label: "되돌리기 전 글" }
      : ({
          id: newId(),
          itemId,
          body: item.body,
          ...(item.doc ? { doc: item.doc } : {}),
          savedAt: now,
          startedAt: now,
          label: "되돌리기 전 글",
        } satisfies Version),
  );
  tx.objectStore("items").put(next);
  tx.objectStore("versions").put({
    id: newId(),
    itemId,
    body: v.body,
    ...(v.doc ? { doc: v.doc } : {}),
    savedAt: now + 1,
    startedAt: now + 1,
    label: "되돌린 글",
  } satisfies Version);
  await done(tx);
  await trimVersions(itemId);
  return next;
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
  if (typeof navigator === "undefined" || !navigator.storage?.persist) return false;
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

// ---- 개수 ----

export type Counts = { works: number; chapters: number; short: number; ssul: number; memo: number };

export function countItems(items: Item[]): Counts {
  const c: Counts = { works: 0, chapters: 0, short: 0, ssul: 0, memo: 0 };
  for (const i of items) {
    if (i.trashedAt) continue;
    if (i.kind === "long") c.works++;
    else if (i.kind === "chapter") c.chapters++;
    else c[i.kind]++;
  }
  return c;
}

export function countLabel(items: Item[]): string {
  const c = countItems(items);
  const parts: string[] = [];
  if (c.works) parts.push(`장편 ${c.works}편(화 ${c.chapters}개)`);
  if (c.short) parts.push(`단편 ${c.short}편`);
  if (c.ssul) parts.push(`썰 ${c.ssul}개`);
  if (c.memo) parts.push(`메모 ${c.memo}개`);
  return parts.length ? parts.join(", ") : "아직 없어요";
}

// ---- 백업 ----

export async function makeBackup(): Promise<Backup> {
  const db = await openDb();
  const tx = db.transaction(["items", "versions"]);
  const items = (await result(tx.objectStore("items").getAll())) as Item[];
  const versions = (await result(tx.objectStore("versions").getAll())) as Version[];
  return { app: "geulseorap", format: BACKUP_FORMAT, exportedAt: Date.now(), items, versions };
}

export async function downloadBackup(): Promise<string> {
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
  return countLabel(backup.items);
}

export class BackupError extends Error {}

// 예전 판(1)의 백업 파일도 열려요. 읽으면서 새 구조로 바꿔요.
export function readBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError("글서랍 백업 파일이 아니에요.");
  }
  const b = data as Record<string, unknown>;
  if (b?.app !== "geulseorap" || !Array.isArray(b.items) || !Array.isArray(b.versions)) {
    throw new BackupError("글서랍 백업 파일이 아니에요.");
  }
  if (typeof b.format !== "number" || b.format > BACKUP_FORMAT) {
    throw new BackupError("이 백업 파일은 더 새로운 글서랍에서 만들어져서 열 수 없어요.");
  }
  const { items, versions } = upgradeItems(b.items, b.versions);
  return {
    app: "geulseorap",
    format: BACKUP_FORMAT,
    exportedAt: typeof b.exportedAt === "number" ? b.exportedAt : Date.now(),
    items: repairWorks(items),
    versions,
  };
}

// merge: 기존 글에 합치기. 같은 글이 있으면 더 최근에 고친 쪽을 남겨요.
// replace: 이 브라우저의 글을 전부 지우고 백업으로 바꿔요.
// 돌려주는 값은 들어온 글을 "장편 1편(화 3개), 썰 2개"처럼 적은 말이에요.
export async function restoreBackup(backup: Backup, mode: "merge" | "replace"): Promise<string> {
  const current = mode === "merge" ? await getAllItems() : [];
  const mine = new Map(current.map((i) => [i.id, i]));
  const incoming = backup.items.filter((item) => {
    const old = mine.get(item.id);
    return !old || item.updatedAt > old.updatedAt;
  });
  for (const item of incoming) mine.set(item.id, item);
  const merged = repairWorks([...mine.values()]);
  const db = await openDb();
  const tx = db.transaction(["items", "versions"], "readwrite");
  const items = tx.objectStore("items");
  const versions = tx.objectStore("versions");
  if (mode === "replace") {
    items.clear();
    versions.clear();
  }
  for (const item of merged) items.put(item);
  for (const v of backup.versions) versions.put(v);
  await done(tx);
  return countLabel(incoming);
}

export const KIND_LABEL: Record<Kind, string> = {
  long: "장편",
  chapter: "화",
  short: "단편",
  ssul: "썰",
  memo: "메모",
};
