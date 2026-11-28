import { describe, expect, it } from "vitest";
import { jobSeed, layoutMusic, playOrder, reshuffleSeed } from "./musicLayout";

describe("음악 자동 채우기", () => {
  it("음악이 충분하면 순서대로 깔고 마지막 곡은 영상 끝에서 자른다", () => {
    const l = layoutMusic([100, 200, 300], 250, true);
    expect(l.placements.map((p) => [p.index, p.offset, p.length, p.cut])).toEqual([[0, 0, 100, false], [1, 100, 150, true]]);
    expect(l.silence).toBe(0);
  });
  it("모자라면 처음 곡부터 반복", () => {
    const l = layoutMusic([60, 40], 230, true);
    expect(l.placements.map((p) => [p.index, p.round, p.offset, p.length])).toEqual([
      [0, 0, 0, 60], [1, 0, 60, 40], [0, 1, 100, 60], [1, 1, 160, 40], [0, 2, 200, 30],
    ]);
    expect(l.placements[4].cut).toBe(true);
    expect(l.silence).toBe(0);
  });
  it("반복을 끄면 남는 부분은 무음", () => {
    const l = layoutMusic([60, 40], 230, false);
    expect(l.placements).toHaveLength(2);
    expect(l.silence).toBe(130);
  });
  it("음악이 없거나 영상이 없으면 빈 배치", () => {
    expect(layoutMusic([], 100, true)).toEqual({ placements: [], silence: 100 });
    expect(layoutMusic([10], 0, true).placements).toEqual([]);
  });
});

describe("음악 무작위 순서", () => {
  const idx = (l: ReturnType<typeof layoutMusic>) => l.placements.map((p) => p.index);
  it("같은 seed면 늘 같은 순서, 다른 seed면 다를 수 있다", () => {
    const a = layoutMusic([60, 70, 80, 90, 100], 2000, true, 42);
    expect(idx(layoutMusic([60, 70, 80, 90, 100], 2000, true, 42))).toEqual(idx(a));
    const seeds = [1, 2, 3, 4, 5, 6, 7, 8].map((s) => idx(layoutMusic([60, 70, 80, 90, 100], 300, false, s)).join());
    expect(new Set(seeds).size).toBeGreaterThan(1);
  });
  it("바퀴마다 모든 곡이 한 번씩, 같은 곡이 바로 이어지지 않는다", () => {
    for (const n of [2, 3, 5, 8]) {
      for (let seed = 1; seed <= 200; seed++) {
        const l = layoutMusic(Array.from({ length: n }, (_, i) => 30 + i), 3000, true, seed);
        const seq = idx(l);
        for (let k = 1; k < seq.length; k++) expect(seq[k]).not.toBe(seq[k - 1]);
        const rounds = new Map<number, number[]>();
        for (const p of l.placements) rounds.set(p.round, [...(rounds.get(p.round) ?? []), p.index]);
        const full = [...rounds.values()].slice(0, -1); // 마지막 바퀴는 영상 끝에서 잘릴 수 있다
        for (const r of full) expect([...r].sort((x, y) => x - y)).toEqual(Array.from({ length: n }, (_, i) => i));
      }
    }
  });
  it("영상 길이 맞추기는 목록 순서와 같다: 끝에서 자르고, 반복을 끄면 남는 곳은 무음", () => {
    const l = layoutMusic([60, 40, 50], 230, true, 7);
    expect(l.placements.reduce((a, p) => a + p.length, 0)).toBeCloseTo(230);
    expect(l.placements[l.placements.length - 1].cut).toBe(true);
    expect(l.silence).toBe(0);
    const once = layoutMusic([60, 40, 50], 230, false, 7);
    expect([...idx(once)].sort()).toEqual([0, 1, 2]);
    expect(once.silence).toBeCloseTo(80);
  });
  it("곡이 하나면 섞어도 그 곡만 반복", () => {
    expect(idx(layoutMusic([100], 250, true, 9))).toEqual([0, 0, 0]);
  });
  it("작업마다 seed: 첫 작업은 그대로, 나머지는 서로 다르다", () => {
    expect(jobSeed(123, 0)).toBe(123);
    const s = [0, 1, 2, 3].map((i) => jobSeed(123, i));
    expect(new Set(s).size).toBe(4);
    for (const x of s) expect(Number.isInteger(x) && x >= 0 && x < 2 ** 32).toBe(true);
  });
  it("다시 섞으면 첫 바퀴 순서가 바뀐다", () => {
    for (let old = 1; old <= 30; old++) {
      const before = idx(layoutMusic([60, 70, 80], 210, false, old)).join();
      let k = 1000;
      const next = reshuffleSeed(old, playOrder([60, 70, 80], 210, false), () => k++);
      expect(idx(layoutMusic([60, 70, 80], 210, false, next)).join()).not.toBe(before);
    }
  });
});

describe("시작곡", () => {
  const idx = (l: ReturnType<typeof layoutMusic>) => l.placements.map((p) => p.index);
  it("목록 순서: 시작곡 다음에 나머지를 목록 순서로, 다음 바퀴부터는 목록 순서", () => {
    expect(idx(layoutMusic([10, 10, 10], 60, true, undefined, 2))).toEqual([2, 0, 1, 0, 1, 2]);
  });
  it("목록 순서에서도 같은 곡이 바로 이어지지 않는다", () => {
    // [A, B]에서 B가 시작곡: B A 다음 바퀴가 A로 시작하면 이어지므로 밀어 둔다
    expect(idx(layoutMusic([10, 10], 60, true, undefined, 1))).toEqual([1, 0, 1, 0, 1, 0]);
  });
  it("무작위: 늘 시작곡으로 시작하고, 같은 곡이 바로 이어지지 않는다", () => {
    for (const n of [2, 3, 5]) {
      for (let f = 0; f < n; f++) {
        for (let seed = 1; seed <= 100; seed++) {
          const seq = idx(layoutMusic(Array.from({ length: n }, () => 20), 20 * n * 4, true, seed, f));
          expect(seq[0]).toBe(f);
          expect([...seq.slice(0, n)].sort()).toEqual(Array.from({ length: n }, (_, i) => i));
          for (let k = 1; k < seq.length; k++) expect(seq[k]).not.toBe(seq[k - 1]);
        }
      }
    }
  });
  it("반복을 꺼도 시작곡이 맨 처음", () => {
    expect(idx(layoutMusic([10, 10, 10], 30, false, 3, 1))[0]).toBe(1);
  });
});

describe("시작곡이 있을 때 다시 섞기", () => {
  it("시작곡은 그대로 두고 재생 순서가 바뀐다", () => {
    for (let old = 1; old <= 30; old++) {
      const order = playOrder([60, 70, 80], 210, false, 2);
      let k = 5000;
      const next = reshuffleSeed(old, order, () => k++);
      expect(order(next)).not.toBe(order(old));
      expect(order(next).startsWith("2,")).toBe(true);
    }
  });
});
