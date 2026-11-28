/**
 * 음악 트랙 배치: 영상 길이만큼 음악을 순서대로 깔고, 모자라면 반복하고, 영상 끝에서 자른다.
 * 무작위(seed)면 한 바퀴마다 모든 곡을 한 번씩 섞어 쓴다: 한 곡이 다시 나오기 전에 다른 곡이 모두 한 번씩 나오고,
 * 바퀴가 바뀌는 곳에서도 직전 곡이 바로 다시 나오지 않는다 (곡이 하나뿐일 때만 이어진다).
 * 같은 seed면 늘 같은 순서라 타임라인·안내·인코딩 결과가 같다.
 * first(시작곡)를 주면 그 곡이 영상 맨 처음에 나오고, 첫 바퀴의 나머지는 다른 곡들(목록 순서 또는 섞은 순서)이다.
 * 다음 바퀴부터는 시작곡도 다른 곡과 똑같이 다룬다. 어느 바퀴든 직전 곡이 바로 다시 나오지 않는다.
 */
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

/** seed로 정해지는 0~1 난수열 (mulberry32) */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 한 바퀴 섞기. prev(직전 곡)가 첫 곡이 되면 다른 곡과 자리를 바꾼다 */
export function shuffleRound<T>(items: T[], rand: () => number, same: (x: T) => boolean = () => false): T[] {
  const out = [...items];
  for (let k = out.length - 1; k > 0; k--) {
    const j = Math.floor(rand() * (k + 1));
    [out[k], out[j]] = [out[j], out[k]];
  }
  if (out.length > 1 && same(out[0])) {
    const j = 1 + Math.floor(rand() * (out.length - 1));
    [out[0], out[j]] = [out[j], out[0]];
  }
  return out;
}

/** 클립마다 따로 만들 때 작업마다 다른 순서가 되도록 seed를 바꾼다 (첫 작업은 그대로) */
export const jobSeed = (seed: number, i: number): number => (i === 0 ? seed >>> 0 : Math.imul((seed ^ Math.imul(i, 0x9e3779b9)) >>> 0, 0x85ebca6b) >>> 0);

/** 시작곡으로 정한 곡의 목록 위치 (없으면 undefined) */
export const firstSong = (music: { first?: boolean }[]): number | undefined => {
  const i = music.findIndex((m) => m.first);
  return i < 0 ? undefined : i;
};

/** 새로 섞을 seed */
export const newSeed = (): number => Math.floor(Math.random() * 0x100000000) >>> 0;

/** "다시 섞기": 실제 재생 순서(orderOf)가 지금(old)과 달라지는 새 seed */
export function reshuffleSeed(old: number, orderOf: (seed: number) => string, next: () => number = newSeed): number {
  const before = orderOf(old);
  let s = old;
  for (let k = 0; k < 20; k++) {
    s = next();
    if (s !== old && orderOf(s) !== before) return s;
  }
  return s;
}

/** 이 seed로 섞었을 때의 재생 순서 (다시 섞기에서 비교용) */
export const playOrder = (durations: number[], videoTotal: number, repeat: boolean, first?: number) => (seed: number) =>
  layoutMusic(durations, videoTotal, repeat, seed, first).placements.map((p) => p.index).join();

/** 한 바퀴의 곡 순서 */
function roundOrder<T extends { i: number }>(usable: T[], round: number, rand: (() => number) | null, prev: number, first?: number): T[] {
  const pin = round === 0 ? usable.find((x) => x.i === first) : undefined;
  if (pin) {
    const rest = usable.filter((x) => x !== pin);
    return [pin, ...(rand ? shuffleRound(rest, rand) : rest)];
  }
  if (rand) return shuffleRound(usable, rand, (x) => x.i === prev);
  // 목록 순서: 시작곡 때문에 직전 곡이 이 바퀴 첫 곡이 되면 한 칸 밀어 둔다
  return usable.length > 1 && usable[0].i === prev ? [...usable.slice(1), usable[0]] : usable;
}

/** seed: 있으면 무작위 순서 (없으면 목록 순서). first: 맨 처음에 나올 곡의 목록 위치 */
export function layoutMusic(durations: number[], videoTotal: number, repeat: boolean, seed?: number, first?: number): MusicLayout {
  const placements: MusicPlacement[] = [];
  const usable = durations.map((d, i) => ({ d, i })).filter((x) => x.d > 0.05);
  if (!usable.length || videoTotal <= 0) return { placements, silence: Math.max(0, videoTotal) };
  const rand = seed === undefined ? null : seededRandom(seed);
  let t = 0;
  let round = 0;
  let prev = -1;
  outer: while (t < videoTotal - 1e-6) {
    const order = roundOrder(usable, round, rand, prev, first);
    for (const { d, i } of order) {
      if (t >= videoTotal - 1e-6 || placements.length >= MAX_PLACEMENTS) break outer;
      const length = Math.min(d, videoTotal - t);
      placements.push({ index: i, round, offset: t, length, cut: length < d - 1e-6 });
      t += length;
      prev = i;
    }
    if (!repeat) break;
    round++;
  }
  return { placements, silence: Math.max(0, videoTotal - t) };
}
