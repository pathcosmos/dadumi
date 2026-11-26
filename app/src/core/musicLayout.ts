/** 음악 트랙 배치: 영상 길이만큼 음악을 순서대로 깔고, 모자라면 반복하고, 영상 끝에서 자른다 */
export interface MusicPlacement {
  /** 음악 목록에서의 위치 */
  index: number;
  /** 몇 번째 반복인지 (0 = 처음) */
  round: number;
  /** 영상 타임라인에서 시작 시각 */
  offset: number;
  /** 사용하는 길이 (마지막 곡은 영상 끝에서 잘림) */
  length: number;
  /** 영상 끝에서 잘렸는지 */
  cut: boolean;
}

export interface MusicLayout {
  placements: MusicPlacement[];
  /** 음악이 덮지 못해 무음인 길이 (반복을 끄면 생길 수 있음) */
  silence: number;
}

/** 반복 횟수 상한 (짧은 효과음 하나로 몇 시간을 채우는 실수 방지) */
export const MAX_PLACEMENTS = 500;

export function layoutMusic(durations: number[], videoTotal: number, repeat: boolean): MusicLayout {
  const placements: MusicPlacement[] = [];
  const usable = durations.map((d, i) => ({ d, i })).filter((x) => x.d > 0.05);
  if (!usable.length || videoTotal <= 0) return { placements, silence: Math.max(0, videoTotal) };
  let t = 0;
  let round = 0;
  outer: while (t < videoTotal - 1e-6) {
    for (const { d, i } of usable) {
      if (t >= videoTotal - 1e-6 || placements.length >= MAX_PLACEMENTS) break outer;
      const length = Math.min(d, videoTotal - t);
      placements.push({ index: i, round, offset: t, length, cut: length < d - 1e-6 });
      t += length;
    }
    if (!repeat) break;
    round++;
  }
  return { placements, silence: Math.max(0, videoTotal - t) };
}
