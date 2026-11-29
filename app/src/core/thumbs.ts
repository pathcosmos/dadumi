/**
 * 타임라인 필름스트립과 마우스를 올렸을 때의 작은 그림 (Rust video_thumbs가 만든 키프레임 그림).
 * 파일마다 THUMB_STEP초마다 하나씩, dir/0001.jpg부터 times 순서대로 있다.
 */

/** 썸네일 간격(초). 파일 길이와 상관없이 같아서 캐시가 한 가지로 남는다. 1시간 영상이면 1800장, 15MB 안팎 */
export const THUMB_STEP = 2;

export type ThumbSet = { dir: string; times: number[] };

/** 그림 파일 경로 (i는 0부터) */
export const thumbPath = (s: ThumbSet, i: number) => `${s.dir}/${String(i + 1).padStart(4, "0")}.jpg`;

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
