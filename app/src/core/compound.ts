import { timeline, type Block, type Clips } from "./editor";
import type { Segment } from "./project";

/**
 * "컴파운드" 방식 편집: 여러 파일을 이어 붙인 하나의 타임라인(현재 남아 있는 구간들의 연결) 위에서
 * 시간 범위를 지정해 잘라낸다. 결과는 클립별 '남길 구간'으로 저장되므로, 잘라낸 결과에서 다시 자르는 것
 * (컴파운드를 다시 만들고 또 자르기)도 같은 함수를 반복 호출하면 된다.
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
    // 클립 전체가 잘려 나가면 목록에서 뺀다 (Resolve에서 타임라인의 클립이 사라지는 것과 같음)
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
