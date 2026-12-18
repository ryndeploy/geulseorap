// 두 글을 문단 단위로 먼저 비교하고, 바뀐 문단 안은 낱말 단위로 다시 비교해요.

export type Op = { type: "same" | "add" | "del"; value: string };
export type Para =
  | { kind: "same"; text: string }
  | { kind: "add"; text: string }
  | { kind: "del"; text: string }
  | { kind: "change"; parts: Op[] };

// Myers 방식 비교. 너무 많이 다르면(limit 넘음) 통째로 지우고 더한 것으로 봐요.
function myers(a: string[], b: string[], limit = 1200): Op[] {
  const n = a.length;
  const m = b.length;
  const max = Math.min(n + m, limit);
  const offset = max + 1;
  let v = new Int32Array(2 * max + 3);
  const trace: Int32Array[] = [];
  let found = -1;
  for (let d = 0; d <= max; d++) {
    trace.push(v.slice());
    const next = v.slice();
    for (let k = -d; k <= d; k += 2) {
      let x: number;
      if (k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1])) x = v[offset + k + 1];
      else x = v[offset + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) {
        x++;
        y++;
      }
      next[offset + k] = x;
      if (x >= n && y >= m) {
        found = d;
        break;
      }
    }
    v = next;
    if (found >= 0) {
      trace.push(v.slice());
      break;
    }
  }
  if (found < 0) {
    return [...a.map((value) => ({ type: "del" as const, value })), ...b.map((value) => ({ type: "add" as const, value }))];
  }
  // 거꾸로 따라가며 길을 찾아요.
  const ops: Op[] = [];
  let x = n;
  let y = m;
  for (let d = found; d > 0; d--) {
    const vv = trace[d];
    const k = x - y;
    let prevK: number;
    if (k === -d || (k !== d && vv[offset + k - 1] < vv[offset + k + 1])) prevK = k + 1;
    else prevK = k - 1;
    const prevX = vv[offset + prevK];
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) {
      ops.push({ type: "same", value: a[--x] });
      y--;
    }
    if (x === prevX) ops.push({ type: "add", value: b[--y] });
    else ops.push({ type: "del", value: a[--x] });
  }
  while (x > 0 && y > 0) {
    ops.push({ type: "same", value: a[--x] });
    y--;
  }
  return ops.reverse();
}

function tokens(text: string) {
  return text.match(/\s+|[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu) ?? [];
}

// 같은 종류가 이어지면 하나로 합쳐요.
function merge(ops: Op[]): Op[] {
  const out: Op[] = [];
  for (const op of ops) {
    const last = out.at(-1);
    if (last && last.type === op.type) last.value += op.value;
    else out.push({ ...op });
  }
  return out;
}

function wordDiff(a: string, b: string): Op[] {
  return merge(myers(tokens(a), tokens(b)));
}

// 두 문단이 얼마나 비슷한지(0~1). 많이 다르면 고친 것보다 바꾼 것으로 보여요.
function similar(ops: Op[]) {
  let same = 0;
  let all = 0;
  for (const op of ops) {
    const len = op.value.replace(/\s/g, "").length;
    all += len;
    if (op.type === "same") same += len;
  }
  return all ? same / all : 1;
}

export function diffText(before: string, after: string): Para[] {
  const a = before.split("\n");
  const b = after.split("\n");
  const ops = myers(a, b);
  const out: Para[] = [];
  let i = 0;
  while (i < ops.length) {
    if (ops[i].type === "same") {
      out.push({ kind: "same", text: ops[i].value });
      i++;
      continue;
    }
    const dels: string[] = [];
    const adds: string[] = [];
    while (i < ops.length && ops[i].type !== "same") {
      if (ops[i].type === "del") dels.push(ops[i].value);
      else adds.push(ops[i].value);
      i++;
    }
    const pairs = Math.min(dels.length, adds.length);
    for (let j = 0; j < pairs; j++) {
      const parts = wordDiff(dels[j], adds[j]);
      if (similar(parts) >= 0.35) out.push({ kind: "change", parts });
      else {
        out.push({ kind: "del", text: dels[j] });
        out.push({ kind: "add", text: adds[j] });
      }
    }
    for (const t of dels.slice(pairs)) out.push({ kind: "del", text: t });
    for (const t of adds.slice(pairs)) out.push({ kind: "add", text: t });
  }
  return out;
}

// 더한 글자, 지운 글자 수(띄어쓰기 빼고).
export function diffCount(paras: Para[]) {
  let added = 0;
  let removed = 0;
  const len = (t: string) => t.replace(/\s/g, "").length;
  for (const p of paras) {
    if (p.kind === "add") added += len(p.text);
    else if (p.kind === "del") removed += len(p.text);
    else if (p.kind === "change") {
      for (const op of p.parts) {
        if (op.type === "add") added += len(op.value);
        else if (op.type === "del") removed += len(op.value);
      }
    }
  }
  return { added, removed };
}
