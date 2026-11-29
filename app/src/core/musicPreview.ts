import type { MusicPlacement } from "./musicLayout";

/**
 * 미리보기 재생에서 음악을 인코딩 결과와 같게 들려주기 위한 계산.
 * 인코딩은 곡들을 배치(layoutMusic) 순서대로 이어 붙이고, 영상 처음·끝에서 페이드하고, 음악·원본 크기를 곱한다
 * (core/buildCommand.ts musicFilter·audioFilter). 미리보기는 같은 배치에서 지금 위치의 곡과 곡 안의 위치를 찾는다.
 */

/** 타임라인 시각 t에 나오는 배치(placements의 위치)와 그 곡 안의 위치(초). 음악이 없는 곳(무음)이면 null */
export function musicAt(placements: MusicPlacement[], t: number): { i: number; at: number } | null {
  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    if (t >= p.offset - 1e-6 && t < p.offset + p.length - 1e-6) return { i, at: Math.max(0, t - p.offset) };
  }
  return null;
}

/** 페이드 배율 0~1 (ffmpeg afade 기본과 같은 직선). fadeIn은 영상 처음부터, fadeOut은 영상 끝까지 */
export function fadeAt(t: number, total: number, fadeIn: number, fadeOut: number): number {
  let k = 1;
  if (fadeIn > 0 && t < fadeIn) k = Math.min(k, Math.max(0, t / fadeIn));
  if (fadeOut > 0 && t > total - fadeOut) k = Math.min(k, Math.max(0, (total - t) / fadeOut));
  return k;
}

/** 곡 크기 맞추기의 dB를 배율로 */
export const dbToGain = (db: number) => 10 ** (db / 20);

/**
 * 미리보기 소리 크기. 웹 플레이어 볼륨은 1(100%)을 넘을 수 없어서, 음악·원본 중 큰 쪽이 1을 넘으면
 * 둘을 같은 비율로 줄인다: 전체가 조금 작게 들려도 음악과 원본의 크기 비율은 인코딩 결과와 같다.
 * music: 곡마다의 음악 배율(음악 크기 × 크기 맞추기), original: 원본 소리 배율 (원본 소리를 빼면 0)
 */
export function previewLevels(music: number[], original: number): { music: number[]; original: number } {
  const top = Math.max(original, ...music, 0);
  const k = top > 1 ? 1 / top : 1;
  return { music: music.map((m) => m * k), original: original * k };
}
