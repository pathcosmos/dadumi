/**
 * 타임라인 필름스트립과 마우스를 올렸을 때의 작은 그림 (Rust video_thumbs가 만든 키프레임 그림).
 * 파일마다 THUMB_STEP초마다 하나씩, dir/0001.jpg부터 times 순서대로 있다.
 */

/** 썸네일 간격(초). 파일 길이와 상관없이 같아서 캐시가 한 가지로 남는다. 1시간 영상이면 1800장, 15MB 안팎 */
export const THUMB_STEP = 2;

/**
 * partial: 아직 만드는 중 (times는 그때까지 다 쓴 그림만).
 * files: 그림 파일 이름 (times 순서). 없으면 0001.jpg부터 차례로. 쓰는 구간을 먼저 만든 그림(q_…)이 섞일 때 온다.
 * covered: 만드는 중일 때 그림이 있는 원본 구간들. 이 밖은 아직 그림이 없다
 */
export type ThumbSet = { dir: string; times: number[]; partial?: boolean; files?: string[]; covered?: [number, number][] };

/** 쓰는 구간을 먼저 만들 때 조각 앞뒤로 더 만들어 두는 여유(초): 조각 끝을 조금 늘려도 그림이 있게 */
export const QUICK_MARGIN = 5;

/**
 * 원본 시각 source에 보여 줄 그림의 번호. 없으면 -1.
 * 만드는 중이면 아직 못 만든 뒷부분(마지막 그림 + THUMB_STEP 너머)에 마지막 그림을 늘어놓지 않고 비워 둔다.
 */
export function pickThumb(s: ThumbSet, source: number): number {
  const i = thumbIndex(s.times, source);
  if (i < 0 || !s.partial) return i;
  // 만드는 중: 그림이 있는 구간 밖이면 비워 둔다 (가장 가까운 그림이 멀리 있는 것을 늘어놓지 않게)
  if (s.covered) return s.covered.some(([a, b]) => source >= a - 1e-6 && source <= b + 1e-6) ? i : -1;
  return source > s.times[s.times.length - 1] + THUMB_STEP ? -1 : i;
}

/**
 * 만드는 중 알림(Rust "thumbs-progress")을 반영한 값. 이미 다 만들었거나(partial 아님) 실패로 끝난(null) 파일은 그대로:
 * 알림이 끝난 결과보다 늦게 와도 덮어쓰지 않게.
 */
export function withProgress(cur: ThumbSet | null | undefined, p: ThumbSet): ThumbSet | null | undefined {
  if (cur === null || (cur && !cur.partial) || !p.times.length) return cur;
  if (cur && cur.dir === p.dir && cur.times.length > p.times.length) return cur;
  return { ...p, partial: true };
}

/** 그림 폴더의 i번째 그림 파일 이름 */
const thumbFile = (s: ThumbSet, i: number) => s.files?.[i] ?? `${String(i + 1).padStart(4, "0")}.jpg`;

/** 그림 파일 경로 (i는 0부터) */
export const thumbPath = (s: ThumbSet, i: number) => `${s.dir}/${thumbFile(s, i)}`;

/** 겹치거나 맞닿은 구간을 합쳐 시작 순서로 */
export function mergeRanges(r: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (const [a, b] of r.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0])) {
    const l = out[out.length - 1];
    if (l && a <= l[1]) l[1] = Math.max(l[1], b);
    else out.push([a, b]);
  }
  return out;
}

/** 파일마다 타임라인에서 쓰는 원본 구간 (조각 앞뒤로 margin초 여유, 파일 길이 안에서) */
export function usedRanges(clips: { path: string; duration: number; segments: { start: number; end: number }[] }[], margin = QUICK_MARGIN): Record<string, [number, number][]> {
  const by: Record<string, [number, number][]> = {};
  for (const c of clips)
    for (const s of c.segments) (by[c.path] ??= []).push([Math.max(0, s.start - margin), Math.min(c.duration, s.end + margin)]);
  return Object.fromEntries(Object.entries(by).map(([k, v]) => [k, mergeRanges(v)]));
}

/** 쓰는 구간의 그림을 먼저 만들어야 하는지: 아직 아무것도 없거나, 만드는 중인데 그림 없는 구간을 쓰고 있으면 */
export function needsQuick(s: ThumbSet | null | undefined, ranges: [number, number][] | undefined): boolean {
  if (s === null || !ranges?.length) return false;
  if (s === undefined) return true;
  if (!s.partial) return false;
  const cov = s.covered ?? [];
  return ranges.some(([a, b]) => !cov.some(([x, y]) => a >= x - 1e-6 && b <= y + 1e-6));
}

/** 원본 시각 source에 가장 가까운 그림의 번호. 그림이 없으면 -1 */
export function thumbIndex(times: number[], source: number): number {
  if (!times.length) return -1;
  let lo = 0;
  let hi = times.length - 1;
  // source 이하인 마지막 그림
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (times[mid] <= source) lo = mid;
    else hi = mid - 1;
  }
  const next = lo + 1;
  return next < times.length && times[next] - source < source - times[lo] ? next : lo;
}

/**
 * 조각 하나에 깔 그림 칸들: 조각 너비(px)를 tileW px 칸으로 나누고, 칸 가운데의 원본 시각을 고른다.
 * start/length: 조각의 원본 시작과 길이(초). 마지막 칸은 조각 끝에서 잘린다.
 */
export function stripTiles(start: number, length: number, widthPx: number, tileW: number): { x: number; source: number }[] {
  if (!(widthPx > 0) || !(length > 0) || !(tileW > 0)) return [];
  const n = Math.max(1, Math.ceil(widthPx / tileW));
  const out: { x: number; source: number }[] = [];
  for (let i = 0; i < n; i++) {
    const mid = Math.min(widthPx, i * tileW + tileW / 2);
    out.push({ x: i * tileW, source: start + (mid / widthPx) * length });
  }
  return out;
}
