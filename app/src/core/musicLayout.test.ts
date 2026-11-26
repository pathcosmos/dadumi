import { describe, expect, it } from "vitest";
import { layoutMusic } from "./musicLayout";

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
