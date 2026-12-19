// 특수 블록 14가지: 소설 속에 넣는 댓글창, 메신저, 뉴스 같은 화면.
// 블록 하나는 종류(kind)와 내용(data)을 가진 덩어리예요. 내용은 HTML의 data-sb-data에 JSON으로 들어가서
// 저장, 버전 기록, 미리보기, 복사 어디서나 같은 모양으로 다시 그려져요.
import type { DOMOutputSpec } from "@tiptap/pm/model";

export type Kind =
  | "quote"
  | "comments"
  | "messenger"
  | "sms"
  | "group"
  | "sns"
  | "board"
  | "news"
  | "status"
  | "letter"
  | "call"
  | "search"
  | "notice"
  | "caption";

export type Row = { name: string; text: string; meta: string; me: boolean; reply: boolean };
export type BlockData = { title: string; sub: string; body: string; meta: string; rows: Row[]; hide: boolean; color: string };

type FieldKey = "title" | "sub" | "body" | "meta";
type Field = { label: string; placeholder?: string; long?: boolean; after?: boolean }; // after: 줄 목록 아래에 보여요
type RowSpec = {
  label: string; // 줄 하나를 부르는 말 (댓글, 말풍선 …)
  add: string; // 더하기 버튼 글
  name?: string; // 이름 칸 이름. 없으면 이름 칸을 안 보여요
  text: string; // 내용 칸 이름
  meta?: string; // 시간 같은 작은 칸 이름
  me?: boolean; // 나/상대 고르기
  reply?: boolean; // 답글(ㄴ) 고르기
  long?: boolean; // 내용 칸을 여러 줄로
};
export type BlockSpec = {
  label: string;
  desc: string;
  mark: string; // 고르는 창의 작은 표시 글자
  fields: Partial<Record<FieldKey, Field>>;
  rows?: RowSpec;
  hide?: string; // 이름 가리기 칸 이름
  color?: string; // 색 고르기 칸 이름
  sample: BlockData;
};

// 블록 색으로 고를 수 있는 색. 맨 앞이 기본색이에요.
export const BLOCK_COLORS: { value: string; label: string }[] = [
  { value: "#4f8fdc", label: "파랑" },
  { value: "#3fb6a8", label: "청록" },
  { value: "#4caf6a", label: "초록" },
  { value: "#d4a72c", label: "금색" },
  { value: "#e07b39", label: "주황" },
  { value: "#d9534f", label: "빨강" },
  { value: "#d966a8", label: "분홍" },
  { value: "#9b6ddb", label: "보라" },
  { value: "#9aa3ad", label: "회색" },
];
export const isColor = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

const row = (name: string, text: string, meta = "", extra: Partial<Row> = {}): Row => ({ name, text, meta, me: false, reply: false, ...extra });
const data = (d: Partial<BlockData>): BlockData => ({ title: "", sub: "", body: "", meta: "", rows: [], hide: false, color: "", ...d });

export const KINDS: Kind[] = [
  "quote",
  "comments",
  "messenger",
  "sms",
  "group",
  "sns",
  "board",
  "news",
  "status",
  "letter",
  "call",
  "search",
  "notice",
  "caption",
];

export const BLOCKS: Record<Kind, BlockSpec> = {
  quote: {
    label: "인용문",
    desc: "책이나 노래, 남의 말을 따로 떼어 보여 줘요",
    mark: "“",
    fields: { body: { label: "인용할 글", long: true }, sub: { label: "출처", placeholder: "누가, 어디서" } },
    sample: data({ body: "비가 오면 버스는 늘 조금씩 늦었다.", sub: "도윤의 일기장" }),
  },
  comments: {
    label: "댓글창",
    desc: "글 아래 댓글과 답글(ㄴ)이 달린 모양이에요",
    mark: "ㄴ",
    fields: { title: { label: "댓글창 제목", placeholder: "댓글" } },
    rows: { label: "댓글", add: "댓글 더하기", name: "닉네임", text: "댓글", meta: "시간이나 좋아요", reply: true },
    hide: "닉네임을 ??로 가리기",
    sample: data({
      title: "댓글",
      rows: [
        row("정류장지박령", "어제 그 버스 또 안 왔다던데", "3분 전"),
        row("익명", "아 뭐했네", "1분 전", { reply: true }),
        row("우산없음", "비 오는 날만 오는 버스 아님?", "방금"),
      ],
    }),
  },
  messenger: {
    label: "메신저 대화",
    desc: "두 사람이 주고받는 말풍선이에요",
    mark: "말",
    fields: { title: { label: "대화 상대 이름" } },
    rows: { label: "말풍선", add: "말풍선 더하기", text: "말", meta: "시간", me: true, long: true },
    sample: data({
      title: "서하",
      rows: [row("", "오늘도 비 와요", "오후 11:02"), row("", "우산 챙겼어요?", "오후 11:03", { me: true }), row("", "아뇨. 정류장에서 봐요", "오후 11:03")],
    }),
  },
  sms: {
    label: "문자 메시지",
    desc: "휴대폰 문자 화면처럼 보여요",
    mark: "문",
    fields: { title: { label: "보낸 사람이나 번호" } },
    rows: { label: "문자", add: "문자 더하기", text: "문자", meta: "시간", me: true, long: true },
    sample: data({ title: "모르는 번호", rows: [row("", "내일도 이 버스 타요?", "오후 11:48"), row("", "누구세요?", "오후 11:50", { me: true })] }),
  },
  group: {
    label: "단체 대화방",
    desc: "여럿이 이름을 달고 말하는 대화방이에요",
    mark: "단",
    fields: { title: { label: "대화방 이름" }, sub: { label: "인원", placeholder: "4명" } },
    rows: { label: "말풍선", add: "말풍선 더하기", name: "이름", text: "말", meta: "시간", me: true, long: true },
    sample: data({
      title: "3반 단톡",
      sub: "4명",
      rows: [row("민재", "도윤이 어제 정류장에 있었대", "오후 9:10"), row("하린", "누구랑?", "오후 9:11"), row("", "그만해", "오후 9:12", { me: true })],
    }),
  },
  sns: {
    label: "SNS 글",
    desc: "짧은 글과 답글이 달린 SNS 화면이에요",
    mark: "@",
    fields: {
      title: { label: "이름" },
      sub: { label: "아이디", placeholder: "@아이디" },
      body: { label: "글", long: true },
      meta: { label: "시간과 반응", placeholder: "오후 11:50 · 좋아요 12" },
    },
    rows: { label: "답글", add: "답글 더하기", name: "이름", text: "답글" },
    sample: data({
      title: "비 오는 정류장",
      sub: "@rainy_stop",
      body: "오늘도 막차는 3분 늦게 왔다.",
      meta: "오후 11:50 · 좋아요 12",
      rows: [row("우산", "매일 늦는 듯")],
    }),
  },
  board: {
    label: "게시판·웹페이지",
    desc: "가상 커뮤니티 글과 그 아래 댓글이에요",
    mark: "판",
    fields: {
      sub: { label: "사이트 이름", placeholder: "지어낸 이름으로 써 주세요" },
      title: { label: "글 제목" },
      meta: { label: "글쓴이와 날짜", placeholder: "익명 · 12.18 · 조회 302" },
      body: { label: "본문", long: true },
    },
    rows: { label: "댓글", add: "댓글 더하기", name: "닉네임", text: "댓글", meta: "시간", reply: true },
    hide: "닉네임을 ??로 가리기",
    sample: data({
      sub: "동네 이야기 게시판",
      title: "7번 정류장 밤마다 누가 서 있음",
      meta: "익명 · 12.18 · 조회 302",
      body: "우산도 안 쓰고 버스 기다리는 사람 봤다는 분 있나요?",
      rows: [row("ㅇㅇ", "나도 봄", "2분 전"), row("ㅇㅇ", "그거 사람 맞음?", "1분 전", { reply: true })],
    }),
  },
  news: {
    label: "뉴스 기사",
    desc: "신문사 이름과 제목이 있는 기사 화면이에요",
    mark: "뉴",
    fields: {
      sub: { label: "신문사 이름", placeholder: "지어낸 이름으로 써 주세요" },
      title: { label: "기사 제목" },
      meta: { label: "기자와 날짜", placeholder: "김기자 · 2026.12.18" },
      body: { label: "기사 본문", long: true },
    },
    sample: data({
      sub: "한빛일보",
      title: "폭우에 심야 버스 줄줄이 지연",
      meta: "김기자 · 2026.12.18",
      body: "18일 밤 내린 비로 시내 심야 버스 일부가 30분 넘게 늦게 도착했다.",
    }),
  },
  status: {
    label: "상태창",
    desc: "게임처럼 이름과 수치를 보여 주는 창이에요",
    mark: "상",
    fields: { title: { label: "창 제목", placeholder: "상태창" }, body: { label: "아래 한마디", long: true, after: true } },
    rows: { label: "항목", add: "항목 더하기", name: "항목 이름", text: "값" },
    color: "창 색",
    sample: data({
      title: "상태창",
      rows: [row("이름", "윤도윤"), row("체력", "32 / 100"), row("상태", "젖음, 기다리는 중")],
      body: "새로운 퀘스트가 생겼습니다.",
    }),
  },
  letter: {
    label: "편지·쪽지",
    desc: "받는 사람, 본문, 보낸 사람이 있는 편지예요",
    mark: "편",
    fields: {
      title: { label: "받는 사람 줄", placeholder: "서하에게" },
      body: { label: "편지 내용", long: true },
      meta: { label: "날짜" },
      sub: { label: "보낸 사람 줄", placeholder: "도윤이가" },
    },
    sample: data({ title: "서하에게", body: "내일도 비가 오면, 그 정류장에서 기다릴게요.", meta: "12월 18일", sub: "도윤이가" }),
  },
  call: {
    label: "전화 통화",
    desc: "통화 화면과 오가는 말을 보여 줘요",
    mark: "통",
    fields: { title: { label: "통화 상대" }, meta: { label: "통화 상태", placeholder: "통화 중 00:42" } },
    rows: { label: "말", add: "말 더하기", name: "말하는 사람", text: "말", long: true },
    sample: data({ title: "엄마", meta: "통화 중 00:42", rows: [row("엄마", "어디야, 비 많이 온다"), row("도윤", "정류장. 금방 가")] }),
  },
  search: {
    label: "검색창 화면",
    desc: "검색어와 검색 결과 목록이에요",
    mark: "검",
    fields: { title: { label: "검색어" } },
    rows: { label: "검색 결과", add: "결과 더하기", name: "결과 제목", text: "설명", meta: "주소", long: true },
    sample: data({
      title: "7번 정류장 막차 시간",
      rows: [row("7번 버스 시간표", "평일 막차 오후 11시 45분, 비 오는 날은 늦을 수 있어요.", "bus.example")],
    }),
  },
  notice: {
    label: "공지문·포스터",
    desc: "벽에 붙은 안내문이나 포스터예요",
    mark: "공",
    fields: {
      title: { label: "제목" },
      body: { label: "내용", long: true },
      meta: { label: "날짜나 기간" },
      sub: { label: "붙인 곳", placeholder: "시청 교통과" },
    },
    sample: data({ title: "운행 시간 변경 안내", body: "12월 20일부터 7번 버스 막차가 30분 앞당겨집니다.", meta: "2026년 12월", sub: "시 교통과" }),
  },
  caption: {
    label: "시간·장소 자막",
    desc: "장면이 바뀔 때 가운데에 뜨는 자막이에요",
    mark: "자",
    fields: { title: { label: "큰 글", placeholder: "PM 11:48" }, sub: { label: "작은 글", placeholder: "종착역" } },
    sample: data({ title: "PM 11:48", sub: "종착역" }),
  },
};

export const isKind = (v: unknown): v is Kind => typeof v === "string" && (KINDS as string[]).includes(v);

const str = (v: unknown, max = 5000) => (typeof v === "string" ? v.slice(0, max) : "");

// 저장된 JSON을 믿지 않고 모양을 맞춰요.
export function normalize(raw: unknown): BlockData {
  let v: Record<string, unknown> = {};
  if (typeof raw === "string") {
    try {
      const p = JSON.parse(raw);
      if (p && typeof p === "object") v = p as Record<string, unknown>;
    } catch {
      v = {};
    }
  } else if (raw && typeof raw === "object") v = raw as Record<string, unknown>;
  const rows = Array.isArray(v.rows) ? v.rows.slice(0, 200) : [];
  return {
    title: str(v.title, 300),
    sub: str(v.sub, 300),
    body: str(v.body),
    meta: str(v.meta, 300),
    hide: v.hide === true,
    color: isColor(v.color) ? v.color.toLowerCase() : "",
    rows: rows.map((r) => {
      const o = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
      return { name: str(o.name, 200), text: str(o.text), meta: str(o.meta, 200), me: o.me === true, reply: o.reply === true };
    }),
  };
}

export const cloneData = (d: BlockData): BlockData => ({ ...d, rows: d.rows.map((r) => ({ ...r })) });

// 블록 모양을 적는 배열. 글자는 그대로, 태그는 [이름, 속성, ...안쪽].
type Spec = string | [string, ...unknown[]];

// 줄바꿈을 <br>로
function lines(text: string): Spec[] {
  const out: Spec[] = [];
  text.split("\n").forEach((l, i) => {
    if (i) out.push(["br"]);
    if (l) out.push(l);
  });
  return out;
}

type Child = Spec | false | null | undefined | "";
const el = (tag: string, cls: string, ...children: Child[]): Spec => [tag, { class: cls }, ...(children.filter(Boolean) as Spec[])];
const div = (cls: string, ...children: Child[]) => el("div", cls, ...children);
const span = (cls: string, ...children: Child[]) => el("span", cls, ...children);
const block = (cls: string, text: string) => (text ? div(cls, ...lines(text)) : null);

const shownName = (d: BlockData, name: string) => (d.hide ? "??" : name || "익명");

function commentList(d: BlockData): Child[] {
  return d.rows.map((r) =>
    div(
      `sb-cmt${r.reply ? " reply" : ""}`,
      div("sb-cmt-line", r.reply && span("sb-cmt-mark", "ㄴ"), span("sb-name", shownName(d, r.name)), r.meta && span("sb-meta", r.meta)),
      block("sb-cmt-text", r.text),
    ),
  );
}

function bubbles(d: BlockData, names: "none" | "others"): Child[] {
  return d.rows.map((r, i) => {
    const prev = d.rows[i - 1];
    const showName = names === "others" && !r.me && (!prev || prev.me || prev.name !== r.name);
    return div(
      `sb-msg ${r.me ? "me" : "other"}`,
      showName && div("sb-msg-name", r.name || "이름"),
      div("sb-msg-row", span("sb-bubble", ...lines(r.text || " ")), r.meta && span("sb-time", r.meta)),
    );
  });
}

// 블록 모양(에디터, 미리보기, 복사가 다 같이 써요)
export function blockSpec(kind: Kind, d: BlockData): DOMOutputSpec {
  const attrs: Record<string, string> = { "data-sb": kind, "data-sb-data": JSON.stringify(d), class: `sb sb-${kind}` };
  if (BLOCKS[kind].color && isColor(d.color)) attrs.style = `--sb-c: ${d.color}`;
  return ["div", attrs, ...(blockInner(kind, d).filter(Boolean) as Spec[])] as unknown as DOMOutputSpec;
}

function blockInner(kind: Kind, d: BlockData): Child[] {
  switch (kind) {
    case "quote":
      return [block("sb-q-text", d.body || " "), d.sub && div("sb-q-src", d.sub)];
    case "comments":
      return [div("sb-head", span("", d.title || "댓글"), span("sb-count", String(d.rows.length))), ...commentList(d)];
    case "messenger":
      return [div("sb-head sb-chat-head", d.title || "대화 상대"), div("sb-chat", ...bubbles(d, "none"))];
    case "sms":
      return [div("sb-head sb-chat-head", d.title || "보낸 사람"), div("sb-chat", ...bubbles(d, "none"))];
    case "group":
      return [div("sb-head sb-chat-head", span("", d.title || "대화방"), d.sub && span("sb-count", d.sub)), div("sb-chat", ...bubbles(d, "others"))];
    case "sns":
      return [
        div(
          "sb-sns-top",
          span("sb-avatar", (d.title || "?").slice(0, 1)),
          div("sb-sns-who", div("sb-name", d.title || "이름"), d.sub && div("sb-meta", d.sub)),
        ),
        block("sb-sns-text", d.body),
        d.meta && div("sb-meta sb-sns-meta", d.meta),
        d.rows.length > 0 && div("sb-sns-replies", ...commentList({ ...d, hide: false })),
      ];
    case "board":
      return [
        d.sub && div("sb-site", d.sub),
        div("sb-board-title", d.title || "글 제목"),
        d.meta && div("sb-meta sb-board-info", d.meta),
        block("sb-board-body", d.body),
        d.rows.length > 0 && div("sb-head sb-board-cmt", span("", "댓글"), span("sb-count", String(d.rows.length))),
        ...commentList(d),
      ];
    case "news":
      return [
        d.sub && div("sb-press", d.sub),
        div("sb-news-title", d.title || "기사 제목"),
        d.meta && div("sb-meta", d.meta),
        block("sb-news-body", d.body),
      ];
    case "status":
      return [
        div("sb-status-title", d.title || "상태창"),
        ...d.rows.map((r) => div("sb-stat", span("sb-stat-name", r.name), span("sb-stat-val", r.text))),
        block("sb-status-note", d.body),
      ];
    case "letter":
      return [
        d.title && div("sb-letter-to", d.title),
        block("sb-letter-body", d.body || " "),
        (d.meta || d.sub) && div("sb-letter-from", d.meta && div("", d.meta), d.sub && div("", d.sub)),
      ];
    case "call":
      return [
        div("sb-call-top", div("sb-call-name", d.title || "통화 상대"), d.meta && div("sb-meta", d.meta)),
        ...d.rows.map((r) => div("sb-call-line", span("sb-name", r.name || "?"), span("sb-call-text", ...lines(r.text)))),
      ];
    case "search":
      return [
        div("sb-search-bar", span("sb-search-icon", ""), span("", d.title || "검색어")),
        ...d.rows.map((r) =>
          div("sb-result", r.meta && div("sb-result-url", r.meta), div("sb-result-title", r.name || "결과 제목"), block("sb-result-text", r.text)),
        ),
      ];
    case "notice":
      return [
        div("sb-notice-title", d.title || "안내"),
        block("sb-notice-body", d.body),
        (d.meta || d.sub) && div("sb-notice-foot", d.meta && div("", d.meta), d.sub && div("", d.sub)),
      ];
    case "caption":
      return [div("sb-cap-main", d.title || " "), d.sub && div("sb-cap-sub", d.sub)];
  }
}

// 꾸밈 없는 글로 바꿔요(글자 수, 버전 비교, 글만 복사).
export function blockText(kind: Kind, d: BlockData): string {
  const out: string[] = [];
  const push = (...xs: string[]) => xs.forEach((x) => x && out.push(x));
  const said = (name: string, text: string) => `${name}: ${text}`;
  switch (kind) {
    case "quote":
      push(d.body, d.sub && `(${d.sub})`);
      break;
    case "comments":
      push(`[${d.title || "댓글"}]`);
      d.rows.forEach((r) => push(`${r.reply ? "ㄴ " : ""}${said(shownName(d, r.name), r.text)}`));
      break;
    case "messenger":
    case "sms":
      push(`[${d.title || (kind === "sms" ? "문자" : "대화")}]`);
      d.rows.forEach((r) => push(said(r.me ? "나" : d.title || "상대", r.text)));
      break;
    case "group":
      push(`[${d.title || "대화방"}${d.sub ? ` ${d.sub}` : ""}]`);
      d.rows.forEach((r) => push(said(r.me ? "나" : r.name || "이름", r.text)));
      break;
    case "sns":
      push(`${d.title}${d.sub ? ` ${d.sub}` : ""}`, d.body, d.meta);
      d.rows.forEach((r) => push(`ㄴ ${said(r.name || "익명", r.text)}`));
      break;
    case "board":
      push(d.sub && `[${d.sub}]`, d.title, d.meta, d.body);
      d.rows.forEach((r) => push(`${r.reply ? "ㄴ " : ""}${said(shownName(d, r.name), r.text)}`));
      break;
    case "news":
      push(d.sub && `[${d.sub}]`, d.title, d.meta, d.body);
      break;
    case "status":
      push(`[${d.title || "상태창"}]`);
      d.rows.forEach((r) => push(said(r.name, r.text)));
      push(d.body);
      break;
    case "letter":
    case "notice":
      push(d.title, d.body, d.meta, d.sub);
      break;
    case "call":
      push(`[${d.title || "통화"}${d.meta ? ` ${d.meta}` : ""}]`);
      d.rows.forEach((r) => push(said(r.name || "?", r.text)));
      break;
    case "search":
      push(`[검색: ${d.title}]`);
      d.rows.forEach((r) => push(r.name, r.text, r.meta));
      break;
    case "caption":
      push(`[${[d.title, d.sub].filter(Boolean).join(", ")}]`);
      break;
  }
  return out.join("\n");
}
