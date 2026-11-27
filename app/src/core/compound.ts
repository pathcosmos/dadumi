import { timeline, type Block, type Clips, type EditorClip } from "./editor";
import type { Segment } from "./project";

/**
 * 타임라인 편집: 여러 파일을 이어 붙인 하나의 타임라인(현재 남아 있는 구간들의 연결) 위에서
 * 나누고, 지우고, 다듬고, 컴파운드(여러 조각을 하나의 클립으로 묶기)를 만든다.
 * 결과는 항목(파일)별 '남길 구간'과 컴파운드 id로 저장된다.
 */

/** 합친 타임라인의 시간 t → 어느 클립의 원본 몇 초인지 */
export function locate(clips: Clips, t: number): { clipId: string; source: number } | null {
  const { blocks } = timeline(clips);
  for (const b of blocks) if (t >= b.offset && t < b.offset + b.length) return { clipId: b.clipId, source: b.start + (t - b.offset) };
  const last = blocks[blocks.length - 1];
  return last && Math.abs(t - (last.offset + last.length)) < 1e-6 ? { clipId: last.clipId, source: last.end } : null;
}

const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** 합친 타임라인에서 [a, b) 범위를 잘라낸다. 파일 경계를 넘는 범위도 처리한다. */
export function removeRange(clips: Clips, a: number, b: number): Clips {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  if (hi - lo <= 1e-6) return clips;
  const { blocks } = timeline(clips);
  // 클립별로 원본 기준 제거 범위 계산
  const cut = new Map<string, Segment[]>();
  for (const bl of blocks) {
    const s = Math.max(lo, bl.offset);
    const e = Math.min(hi, bl.offset + bl.length);
    if (e - s <= 1e-6) continue;
    const list = cut.get(bl.clipId) ?? [];
    list.push({ start: bl.start + (s - bl.offset), end: bl.start + (e - bl.offset) });
    cut.set(bl.clipId, list);
  }
  if (!cut.size) return clips;
  return clips.flatMap((c) => {
    const rm = cut.get(c.id);
    if (!rm) return [c];
    const keep0 = c.segments.length ? c.segments : [{ start: 0, end: c.duration }];
    let keep: Segment[] = keep0;
    for (const r of rm) {
      keep = keep.flatMap((k) => {
        if (r.end <= k.start || r.start >= k.end) return [k];
        const out: Segment[] = [];
        if (r.start - k.start > 0.05) out.push({ start: k.start, end: r3(r.start) });
        if (k.end - r.end > 0.05) out.push({ start: r3(r.end), end: k.end });
        return out;
      });
    }
    // 클립 전체가 잘려 나가면 목록에서 뺀다
    return keep.length ? [{ ...c, segments: keep }] : [];
  });
}

/** 합친 타임라인 시간 t가 들어 있는 블록 번호 (범위 밖이면 가장 가까운 끝 블록) */
export function blockAt(blocks: Block[], t: number): number {
  if (!blocks.length) return -1;
  for (let i = 0; i < blocks.length; i++) if (t < blocks[i].offset + blocks[i].length) return i;
  return blocks.length - 1;
}

/**
 * 블록 경계 위치 (합친 타임라인 기준)
 * - file: 다른 파일로 넘어가는 자리
 * - split: 같은 파일에서 가위로 나눈 자리 (내용은 이어져 있음 — 합치기로 없앨 수 있음)
 * - cut: 같은 파일에서 중간을 지워 건너뛰는 자리
 */
export function boundaries(blocks: Block[]): { at: number; kind: "file" | "split" | "cut" }[] {
  return blocks.slice(1).map((b, i) => {
    const prev = blocks[i];
    const kind = b.clipId !== prev.clipId ? "file" : Math.abs(b.start - prev.end) < 1e-3 ? "split" : "cut";
    return { at: b.offset, kind };
  });
}

const MIN_PIECE = 0.05;

/** 가위: 합친 타임라인의 시간 t에서 조각을 둘로 나눈다 (경계와 너무 가까우면 그대로) */
export function splitAt(clips: Clips, t: number): Clips {
  const { blocks } = timeline(clips);
  const i = blockAt(blocks, t);
  if (i < 0) return clips;
  const b = blocks[i];
  const s = r3(b.start + (t - b.offset));
  if (s - b.start < MIN_PIECE || b.end - s < MIN_PIECE) return clips;
  return clips.map((c) => {
    if (c.id !== b.clipId) return c;
    if (b.segIndex === null) return { ...c, segments: [{ start: 0, end: s }, { start: s, end: c.duration }] };
    const segs = [...c.segments];
    segs.splice(b.segIndex, 1, { start: segs[b.segIndex].start, end: s }, { start: s, end: segs[b.segIndex].end });
    return { ...c, segments: segs };
  });
}

/** 조각 삭제(리플): 지우면 뒤 조각이 앞으로 당겨진다. 클립의 마지막 조각이면 클립을 목록에서 뺀다. */
export function deletePiece(clips: Clips, clipId: string, segIndex: number | null): Clips {
  return clips.flatMap((c) => {
    if (c.id !== clipId) return [c];
    if (segIndex === null) return [];
    const segs = c.segments.filter((_, i) => i !== segIndex);
    // 구간이 비면 '전체 사용'으로 바뀌므로, 조각을 모두 지운 클립은 빼야 한다
    return segs.length ? [{ ...c, segments: segs }] : [];
  });
}

/** 합치기(컴파운드): 가위로 나뉘어 이어져 있는 조각들을 하나로 합친다 */
export function mergeContiguous(clips: Clips): Clips {
  let changed = false;
  const out = clips.map((c) => {
    if (c.segments.length < 2) return c;
    const segs = [{ ...c.segments[0] }];
    for (const x of c.segments.slice(1)) {
      const last = segs[segs.length - 1];
      if (Math.abs(x.start - last.end) < 1e-3) {
        last.end = x.end;
        changed = true;
      } else segs.push({ ...x });
    }
    return segs.length === c.segments.length ? c : { ...c, segments: segs };
  });
  return changed ? out : clips;
}

/** 나뉜 자리(split)가 있는지 */
export const hasSplits = (clips: Clips) => boundaries(timeline(clips).blocks).some((b) => b.kind === "split");

/** 조각 식별자: 편집 후에도 같은 조각을 가리키도록 원본 범위로 식별한다 */
export interface PieceKey {
  clipId: string;
  start: number;
  end: number;
}

export const pieceKey = (b: Block): PieceKey => ({ clipId: b.clipId, start: b.start, end: b.end });
const sameKey = (a: PieceKey, b: PieceKey) => a.clipId === b.clipId && Math.abs(a.start - b.start) < 1e-6 && Math.abs(a.end - b.end) < 1e-6;

/** 여러 조각 삭제(리플). 클립의 조각이 모두 지워지면 그 클립을 뺀다. */
export function deletePieces(clips: Clips, keys: PieceKey[]): Clips {
  if (!keys.length) return clips;
  return clips.flatMap((c) => {
    const mine = keys.filter((k) => k.clipId === c.id);
    if (!mine.length) return [c];
    const segs = (c.segments.length ? c.segments : [{ start: 0, end: c.duration }]).filter((s) => !mine.some((k) => sameKey(k, { clipId: c.id, ...s })));
    return segs.length ? [{ ...c, segments: segs }] : [];
  });
}

/** 선택한 조각들만 합치기(컴파운드): 선택된 조각끼리 바로 이어져 있으면(가위로 나뉜 자리) 하나로 합친다 */
export function mergePieces(clips: Clips, keys: PieceKey[]): Clips {
  let changed = false;
  const out = clips.map((c) => {
    if (c.segments.length < 2) return c;
    const sel = (s: { start: number; end: number }) => keys.some((k) => sameKey(k, { clipId: c.id, ...s }));
    const segs = [{ ...c.segments[0] }];
    let lastSel = sel(c.segments[0]);
    for (const x of c.segments.slice(1)) {
      const last = segs[segs.length - 1];
      const xs = sel(x);
      if (lastSel && xs && Math.abs(x.start - last.end) < 1e-3) {
        last.end = x.end;
        changed = true;
      } else {
        segs.push({ ...x });
        lastSel = xs;
      }
    }
    return segs.length === c.segments.length ? c : { ...c, segments: segs };
  });
  return changed ? out : clips;
}

/**
 * 조각 다듬기: 조각의 원본 시작/끝을 바꾼다 (타임라인 양 끝 드래그).
 * 같은 파일의 이웃 조각과 겹치지 않게 제한하고, 너무 짧아지면 그대로 둔다.
 */
export function trimPiece(clips: Clips, key: PieceKey, start: number, end: number): Clips {
  let changed = false;
  const out = clips.map((c) => {
    if (c.id !== key.clipId) return c;
    const segs = c.segments.length ? c.segments.map((s) => ({ ...s })) : [{ start: 0, end: c.duration }];
    const i = segs.findIndex((s) => sameKey(key, { clipId: c.id, ...s }));
    if (i < 0) return c;
    const lo = i > 0 ? segs[i - 1].end : 0;
    const hi = i < segs.length - 1 ? segs[i + 1].start : c.duration;
    const s = r3(Math.max(lo, Math.min(start, end)));
    const e = r3(Math.min(hi, Math.max(start, end)));
    if (e - s < MIN_PIECE || (Math.abs(s - segs[i].start) < 1e-6 && Math.abs(e - segs[i].end) < 1e-6)) return c;
    segs[i] = { start: s, end: e };
    changed = true;
    return { ...c, segments: segs };
  });
  // 바뀐 게 없으면 같은 객체를 돌려줘 실행 취소 기록이 쌓이지 않게 한다
  return changed ? out : clips;
}

// ───────── 컴파운드 클립 ─────────

/** 목록·타임라인의 단위: 컴파운드 하나(이어진 항목들) 또는 컴파운드가 아닌 항목 하나 */
export interface Unit {
  /** 컴파운드 id 또는 항목 id */
  key: string;
  compound: string | null;
  /** clips 안의 범위 (first~last, 포함) */
  first: number;
  last: number;
  /** 컴파운드 번호 (1부터, 타임라인 순서). 컴파운드가 아니면 0 */
  n: number;
}

export function units(clips: Clips): Unit[] {
  const out: Unit[] = [];
  let n = 0;
  clips.forEach((c, i) => {
    const prev = out[out.length - 1];
    if (c.compound && prev?.compound === c.compound) prev.last = i;
    else out.push({ key: c.compound ?? c.id, compound: c.compound ?? null, first: i, last: i, n: c.compound ? ++n : 0 });
  });
  return out;
}

export const unitName = (clips: Clips, u: Unit) => (u.compound ? `컴파운드 ${u.n}` : clips[u.first].name);
/** 항목이 속한 단위 */
export const unitOf = (clips: Clips, clipId: string) => {
  const i = clips.findIndex((c) => c.id === clipId);
  return units(clips).find((u) => i >= u.first && i <= u.last) ?? null;
};

const segsOf = (c: EditorClip) => (c.segments.length ? c.segments : [{ start: 0, end: c.duration }]);
/** 바로 이어지는 구간(가위로 나눈 자리)을 하나로 */
const joinSegs = (segs: Segment[]) =>
  segs.reduce<Segment[]>((acc, x) => {
    const last = acc[acc.length - 1];
    if (last && Math.abs(x.start - last.end) < 1e-3) acc[acc.length - 1] = { start: last.start, end: x.end };
    else acc.push({ ...x });
    return acc;
  }, []);
/** 파일 전체 한 구간이면 '전체 사용'([])으로 */
const tidy = (c: EditorClip, segs: Segment[]): Segment[] =>
  segs.length === 1 && segs[0].start < 1e-3 && Math.abs(segs[0].end - c.duration) < 1e-3 ? [] : segs;

/**
 * 정리: 바로 붙어 있는 같은 파일 항목(같은 컴파운드 소속·같은 색 지정)을 하나로 합친다.
 * 컴파운드를 풀거나 옮긴 뒤, 컴파운드 경계 때문에 나뉘었던 파일을 다시 한 항목으로.
 */
export function normalizeEntries(clips: Clips): Clips {
  let changed = false;
  const out: Clips = [];
  for (const c of clips) {
    const prev = out[out.length - 1];
    const a = prev && segsOf(prev);
    const b = segsOf(c);
    // 시간 순서가 이어질 때만 (옮겨서 뒷부분이 앞에 온 경우는 따로 둔다)
    if (prev && a && prev.path === c.path && prev.compound === c.compound && prev.colorStyle === c.colorStyle && b[0].start >= a[a.length - 1].end - 1e-3) {
      const last = a[a.length - 1];
      const merged = Math.abs(b[0].start - last.end) < 1e-3 ? [...a.slice(0, -1), { start: last.start, end: b[0].end }, ...b.slice(1)] : [...a, ...b];
      out[out.length - 1] = { ...prev, segments: tidy(prev, merged) };
      changed = true;
    } else out.push(c);
  }
  return changed ? out : clips;
}

/**
 * 컴파운드 만들기: 선택한 조각들을 하나의 컴파운드 클립으로 묶는다.
 * - 이미 있는 컴파운드의 조각을 하나라도 고르면 그 컴파운드 전체가 들어간다 (다시 합치기)
 * - 선택은 타임라인에서 이어져 있어야 한다. 떨어져 있으면 오류 메시지(문자열)를 돌려준다
 * - 파일의 일부만 들어가면 그 파일을 앞·안·뒤 항목으로 나눈다
 * - 안에서 가위로 나뉘어 이어진 조각은 하나로 합친다
 * - 색 지정: 구성원이 모두 같은 지정이면 유지, 아니면 프로젝트 설정을 따른다
 */
export function makeCompound(clips: Clips, keys: PieceKey[], newId: () => string): Clips | string {
  const { blocks } = timeline(clips);
  const pick = new Set<number>();
  blocks.forEach((b, i) => keys.some((k) => sameKey(k, pieceKey(b))) && pick.add(i));
  if (!pick.size) return clips;
  const compOf = (b: Block) => clips.find((c) => c.id === b.clipId)?.compound;
  const touched = new Set([...pick].map((i) => compOf(blocks[i])).filter(Boolean));
  blocks.forEach((b, i) => touched.has(compOf(b)) && pick.add(i));
  const lo = Math.min(...pick);
  const hi = Math.max(...pick);
  if (hi - lo + 1 !== pick.size) return "떨어져 있는 조각은 하나의 컴파운드로 묶을 수 없습니다. 이어진 조각을 고르세요.";
  const cid = [...touched][0] ?? newId();

  const out: Clips = [];
  const inside: EditorClip[] = [];
  for (const c of clips) {
    const idx = blocks.map((b, i) => (b.clipId === c.id ? i : -1)).filter((i) => i >= 0);
    const segAt = (i: number) => ({ start: blocks[i].start, end: blocks[i].end });
    const before = idx.filter((i) => i < lo).map(segAt);
    const mid = idx.filter((i) => i >= lo && i <= hi).map(segAt);
    const after = idx.filter((i) => i > hi).map(segAt);
    if (!mid.length) {
      out.push(c);
      continue;
    }
    if (before.length) out.push({ ...c, segments: before });
    const m: EditorClip = { ...c, id: before.length ? newId() : c.id, compound: cid, segments: tidy(c, joinSegs(mid)) };
    out.push(m);
    inside.push(m);
    if (after.length) out.push({ ...c, id: newId(), segments: after });
  }
  const style = inside[0].colorStyle;
  const same = inside.every((c) => c.colorStyle === style);
  const result = same
    ? out
    : out.map((c) => {
        if (c.compound !== cid) return c;
        const { colorStyle: _drop, ...rest } = c;
        return rest;
      });
  return normalizeEntries(result);
}

/** 타임라인 전체를 컴파운드 하나로 */
export const compoundAll = (clips: Clips, newId: () => string): Clips => {
  const r = makeCompound(clips, timeline(clips).blocks.map(pieceKey), newId);
  return typeof r === "string" ? clips : r;
};

/** 컴파운드 풀기: 구성 파일들이 다시 각각의 항목이 된다 (색 지정은 각 파일에 그대로 남음) */
export function dissolve(clips: Clips, compound: string): Clips {
  if (!clips.some((c) => c.compound === compound)) return clips;
  return normalizeEntries(
    clips.map((c) => {
      if (c.compound !== compound) return c;
      const { compound: _drop, ...rest } = c;
      return rest;
    }),
  );
}

/** 단위(컴파운드 또는 파일)를 앞/뒤로 옮긴다 */
export function moveUnit(clips: Clips, key: string, dir: -1 | 1): Clips {
  const us = units(clips);
  const i = us.findIndex((u) => u.key === key);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= us.length) return clips;
  const slice = (u: Unit) => clips.slice(u.first, u.last + 1);
  const order = us.map(slice);
  [order[i], order[j]] = [order[j], order[i]];
  return normalizeEntries(order.flat());
}

/** 단위를 타임라인에서 뺀다 (컴파운드면 구성원 모두) */
export function removeUnit(clips: Clips, key: string): Clips {
  const u = units(clips).find((x) => x.key === key);
  if (!u) return clips;
  return normalizeEntries(clips.filter((_, i) => i < u.first || i > u.last));
}

/** 나뉜 자리나 묶을 단위가 있어 '전체를 컴파운드로'가 의미 있는지 */
export const canCompoundAll = (clips: Clips) => {
  const us = units(clips);
  return us.length > 1 || (us.length === 1 && (!us[0].compound || hasSplits(clips)));
};
