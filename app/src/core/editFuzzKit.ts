import { isDeepStrictEqual } from "node:util";
import { expect } from "vitest";
import * as E from "./editor";
import * as C from "./compound";
import * as H from "./history";
import { makeDoc, parseProject, serializeProject } from "./projectDoc";

/** 시드 고정 난수 (mulberry32) */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Op = { name: string; args: unknown[] };

/** 불변식 검사. 어긋나면 이유를 문자열로 */
export function violations(clips: E.Clips): string[] {
  const out: string[] = [];
  const ids = new Set<string>();
  for (const c of clips) {
    if (ids.has(c.id)) out.push(`id 중복 ${c.id}`);
    ids.add(c.id);
    if (!Number.isFinite(c.duration) || c.duration <= 0) out.push(`길이 이상 ${c.id}: ${c.duration}`);
    let prevEnd = -Infinity;
    for (const s of c.segments) {
      if (!Number.isFinite(s.start) || !Number.isFinite(s.end)) out.push(`NaN 구간 ${c.id}`);
      if (s.start < 0 || s.end > c.duration + 1e-9) out.push(`구간이 원본 밖 ${c.id}: ${s.start}-${s.end} / ${c.duration}`);
      if (s.end - s.start <= 0) out.push(`길이 0 이하 구간 ${c.id}: ${s.start}-${s.end}`);
      if (s.start < prevEnd - 1e-9) out.push(`구간 겹침 ${c.id}: ${s.start} < ${prevEnd}`);
      prevEnd = s.end;
    }
  }
  // 컴파운드 구성원은 목록에서 이어져 있어야 한다
  const seen = new Set<string>();
  let cur: string | undefined;
  for (const c of clips) {
    if (c.compound !== cur) {
      if (c.compound && seen.has(c.compound)) out.push(`컴파운드 끊김 ${c.compound}`);
      if (c.compound) seen.add(c.compound);
      cur = c.compound;
    }
  }
  const { blocks, total } = E.timeline(clips);
  const sum = clips.reduce((a, c) => a + (c.segments.length ? c.segments : [{ start: 0, end: c.duration }]).reduce((x, s) => x + (s.end - s.start), 0), 0);
  if (!Number.isFinite(total) || total < 0) out.push(`총 길이 이상 ${total}`);
  if (Math.abs(total - sum) > 1e-6) out.push(`총 길이 ${total} ≠ 구간 합 ${sum}`);
  let off = 0;
  for (const b of blocks) {
    if (!(b.length > 0) || !Number.isFinite(b.length)) out.push(`블록 길이 이상 ${b.length}`);
    if (Math.abs(b.offset - off) > 1e-6) out.push(`블록 오프셋 어긋남`);
    off += b.length;
  }
  return out;
}

const roundTrip = (clips: E.Clips): E.Clips =>
  parseProject(serializeProject(makeDoc("fuzz", clips, [], E.DEFAULT_SETTINGS, "join"))).clips;

/** 한 단계: 난수로 연산을 고르고 적용한다. 같은 (seed, 단계)는 항상 같은 연산 */
export function pickOp(r: () => number, clips: E.Clips, ids: { next: () => string }): { op: Op; apply: (c: E.Clips) => E.Clips } {
  const n = (lo: number, hi: number) => lo + r() * (hi - lo);
  const clipAt = () => (clips.length ? clips[Math.floor(r() * clips.length)] : undefined);
  const total = E.timeline(clips).total;
  const k = Math.floor(r() * 14);
  const c = clipAt();
  const wrap = (name: string, args: unknown[], fn: (c: E.Clips) => E.Clips) => ({ op: { name, args }, apply: fn });
  switch (k) {
    case 0:
    case 1: {
      const id = ids.next();
      const dur = Math.round(n(0.2, 60) * 1000) / 1000;
      const path = `/v/f${Math.floor(r() * 6)}.mp4`;
      return wrap("addClip", [path, dur, id], (x) => E.addClip(x, { path, duration: dur }, id));
    }
    case 2:
      if (c && r() < 0.4) return wrap("removeClip", [c.id], (x) => E.removeClip(x, c.id));
      break;
    case 3:
      if (c) {
        const d = r() < 0.5 ? -1 : 1;
        return wrap("moveClip", [c.id, d], (x) => E.moveClip(x, c.id, d as -1 | 1));
      }
      break;
    case 4:
      if (c) {
        // 일부러 범위 밖·거꾸로·NaN 에 가까운 값도 섞는다
        const a = n(-5, c.duration + 5);
        const b = r() < 0.1 ? a : n(-5, c.duration + 5);
        return wrap("addSegment", [c.id, a, b], (x) => E.addSegment(x, c.id, a, b));
      }
      break;
    case 5:
      if (c) {
        const i = Math.floor(r() * (c.segments.length + 1));
        const a = n(-2, c.duration + 2);
        const b = n(-2, c.duration + 2);
        return wrap("updateSegment", [c.id, i, a, b], (x) => E.updateSegment(x, c.id, i, a, b));
      }
      break;
    case 6:
      if (c) {
        const i = Math.floor(r() * (c.segments.length + 1));
        return r() < 0.7 ? wrap("removeSegment", [c.id, i], (x) => E.removeSegment(x, c.id, i)) : wrap("clearSegments", [c.id], (x) => E.clearSegments(x, c.id));
      }
      break;
    case 7: {
      const t = n(-1, total + 1);
      return wrap("splitAt", [t], (x) => C.splitAt(x, t));
    }
    case 8: {
      const a = n(-1, total + 1);
      const b = n(-1, total + 1);
      return wrap("removeRange", [a, b], (x) => C.removeRange(x, a, b));
    }
    case 9: {
      const blocks = E.timeline(clips).blocks;
      const picks = blocks.filter(() => r() < 0.35).map(C.pieceKey);
      const m = Math.floor(r() * 3);
      if (m === 0) return wrap("deletePieces", [picks], (x) => C.deletePieces(x, picks));
      if (m === 1) return wrap("mergePieces", [picks], (x) => C.mergePieces(x, picks));
      // 이어진 조각 묶기
      const lo = Math.floor(r() * blocks.length);
      const hi = Math.min(blocks.length, lo + 1 + Math.floor(r() * 4));
      const keys = blocks.slice(lo, hi).map(C.pieceKey);
      return wrap("makeCompound", [keys], (x) => {
        const res = C.makeCompound(x, keys, ids.next);
        return typeof res === "string" ? x : res;
      });
    }
    case 10: {
      const blocks = E.timeline(clips).blocks;
      const b = blocks[Math.floor(r() * blocks.length)];
      if (b) {
        const key = C.pieceKey(b);
        const s = b.start + n(-1, b.end - b.start);
        const e = b.start + n(0, b.end - b.start + 1);
        return wrap("trimPiece", [key, s, e], (x) => C.trimPiece(x, key, s, e));
      }
      break;
    }
    case 11:
      if (r() < 0.3) return wrap("compoundAll", [], (x) => C.compoundAll(x, ids.next));
      if (c) {
        const key = c.compound ?? c.id;
        const d = r() < 0.5 ? -1 : 1;
        return r() < 0.7 ? wrap("moveUnit", [key, d], (x) => C.moveUnit(x, key, d as -1 | 1)) : wrap("removeUnit", [key], (x) => C.removeUnit(x, key));
      }
      break;
    case 12:
      if (r() < 0.5 && c?.compound) {
        // 컴파운드 풀기: 구성원의 컴파운드 표시를 지우고, 다시 이어 붙일 수 있는 항목은 정리
        const cid = c.compound;
        return wrap("ungroup", [cid], (x) => C.normalizeEntries(x.map((e) => (e.compound === cid ? (({ compound: _d, ...rest }) => rest)(e) : e))));
      }
      return wrap("normalizeEntries", [], (x) => C.normalizeEntries(x));
    default:
      return wrap("normalizeEntries", [], (x) => C.normalizeEntries(x));
  }
  return wrap("noop", [], (x) => x);
}

export interface RunResult {
  failure?: { step: number; op: Op; reason: string[]; ops: Op[] };
}

/** 시드 하나를 steps 단계 돌린다. 실패하면 처음 어긋난 단계까지의 연산 기록을 돌려준다 */
export function run(seed: number, steps: number): RunResult {
  const r = rng(seed);
  let idn = 0;
  const ids = { next: () => `c${++idn}` };
  let h = H.initHistory<E.Clips>([]);
  const ops: Op[] = [];
  for (let step = 0; step < steps; step++) {
    const u = r();
    const before = h;
    let op: Op;
    if (u < 0.12) {
      op = { name: "undo", args: [] };
      h = H.undo(h);
      // undo 뒤 redo하면 되돌아와야 한다
      const back = H.redo(h);
      if (H.canUndo(before) && (back.present !== before.present || back.past.length !== before.past.length)) return fail(step, op, ["undo→redo가 같은 상태가 아님"]);
    } else if (u < 0.2) {
      op = { name: "redo", args: [] };
      h = H.redo(h);
      const back = H.undo(h);
      if (H.canRedo(before) && back.present !== before.present) return fail(step, op, ["redo→undo가 같은 상태가 아님"]);
    } else {
      const p = pickOp(r, h.present, ids);
      op = p.op;
      h = H.push(h, p.apply(h.present));
      if (h !== before) {
        const u2 = H.undo(h);
        if (u2.present !== before.present) return fail(step, op, ["push 뒤 undo가 이전 상태가 아님"]);
        const r2 = H.redo(u2);
        expect(r2.present).toEqual(h.present);
      }
    }
    ops.push(op);
    const bad = violations(h.present);
    if (bad.length) return fail(step, op, bad);
    // 저장→불러오기 왕복
    let loaded: E.Clips;
    try {
      loaded = roundTrip(h.present);
    } catch (e) {
      return fail(step, op, [`불러오기 실패: ${(e as Error).message}`]);
    }
    if (!isDeepStrictEqual(loaded, h.present)) return fail(step, op, ["저장→불러오기 결과가 다름"]);
  }
  return {};

  function fail(step: number, op: Op, reason: string[]): RunResult {
    return { failure: { step, op, reason, ops: [...ops, op] } };
  }
}
