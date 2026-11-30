import type { MusicPlacement } from "./musicLayout";
import { dbToGain, previewLevels } from "./musicPreview";

/**
 * 음악 목록에서 곡 하나를 들어 보는 미리듣기 계산.
 * 미리보기(Editor)는 영상 시각에 맞춰 곡들을 이어 들려주고, 여기서는 목록의 한 곡을 따로 들려준다.
 */

/** 잘리는 곳 듣기에서 잘리는 지점 몇 초 전부터 들려줄지 */
export const CUT_LEAD = 10;

/** 영상 끝에서 잘리는 곡: 목록 위치, 곡 안에서 들려줄 구간 [from, to), 페이드가 시작되는 곳 */
export interface CutPreview {
  index: number;
  from: number;
  to: number;
  fadeFrom: number;
}

/**
 * 영상이 끝나는 곳에서 잘리는 곡과 그 지점. 배치의 마지막 곡이 잘릴 때만 있다 (음악이 영상보다 짧으면 없음).
 * 곡은 언제나 처음부터 쓰이므로 곡 안의 잘리는 지점은 배치 길이와 같다. 페이드아웃은 영상 끝(= 잘리는 곳)까지.
 */
export function cutPreview(placements: MusicPlacement[], fadeOut: number, lead = CUT_LEAD): CutPreview | null {
  const p = placements[placements.length - 1];
  if (!p || !p.cut || p.length <= 0) return null;
  const to = p.length;
  const fade = Math.max(0, Math.min(fadeOut, to));
  return { index: p.index, from: Math.max(0, to - Math.max(lead, fade)), to, fadeFrom: to - fade };
}

/** 잘리는 곳 듣기의 페이드 배율 0~1 (인코딩의 afade와 같은 직선) */
export function cutGain(at: number, c: CutPreview): number {
  if (at >= c.to) return 0;
  if (c.to <= c.fadeFrom || at <= c.fadeFrom) return 1;
  return Math.max(0, (c.to - at) / (c.to - c.fadeFrom));
}

/**
 * 곡마다 미리듣기 크기 (0~1). 크기 맞추기를 켰으면 곡마다의 dB를 더한다.
 * 플레이어 볼륨은 1을 넘을 수 없으므로, 1을 넘는 곡이 있으면 모든 곡을 같은 비율로 줄여 곡끼리의 크기 차이를 지킨다.
 */
export function trackLevels(paths: string[], gainDb: Record<string, number>): number[] {
  return previewLevels(paths.map((p) => dbToGain(gainDb[p] ?? 0)), 0).music;
}

/** 진행 막대에서 누른 위치(px)를 곡 안의 시각(초)으로 */
export function seekAt(x: number, width: number, dur: number): number {
  if (width <= 0 || dur <= 0) return 0;
  return Math.max(0, Math.min(dur, (x / width) * dur));
}
