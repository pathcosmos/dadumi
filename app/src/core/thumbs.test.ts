import { describe, expect, it } from "vitest";
import { pickThumb, stripTiles, THUMB_STEP, thumbIndex, thumbPath, withProgress, type ThumbSet } from "./thumbs";

describe("thumbIndex", () => {
  const times = [0, 2, 4, 6.1];
  it("picks the nearest picture", () => {
    expect(thumbIndex(times, 0)).toBe(0);
    expect(thumbIndex(times, 0.9)).toBe(0);
    expect(thumbIndex(times, 1.1)).toBe(1);
    expect(thumbIndex(times, 5)).toBe(2);
    expect(thumbIndex(times, 5.1)).toBe(3);
    expect(thumbIndex(times, 99)).toBe(3);
    expect(thumbIndex(times, -1)).toBe(0);
  });
  it("returns -1 without pictures", () => {
    expect(thumbIndex([], 3)).toBe(-1);
  });
});

describe("stripTiles", () => {
  it("fills the piece with tiles and samples each tile's middle", () => {
    // 200px 조각, 64px 칸 → 4칸 (마지막은 8px만 보임)
    const tiles = stripTiles(10, 20, 200, 64);
    expect(tiles.map((x) => x.x)).toEqual([0, 64, 128, 192]);
    expect(tiles[0].source).toBeCloseTo(10 + (32 / 200) * 20);
    expect(tiles[3].source).toBeCloseTo(30); // 칸 가운데가 조각 밖이면 조각 끝
  });
  it("keeps one tile for a narrow piece and none for an empty one", () => {
    expect(stripTiles(0, 5, 10, 64)).toHaveLength(1);
    expect(stripTiles(0, 5, 0, 64)).toEqual([]);
  });
});

describe("thumbPath", () => {
  it("numbers files from 0001", () => {
    expect(thumbPath({ dir: "/c/k", times: [0] }, 0)).toBe("/c/k/0001.jpg");
    expect(thumbPath({ dir: "/c/k", times: [0] }, 1233)).toBe("/c/k/1234.jpg");
  });
});

describe("pictures while they are still being made", () => {
  const done: ThumbSet = { dir: "/c/a", times: [0, 2, 4, 6] };
  const part: ThumbSet = { ...done, partial: true };
  it("pickThumb leaves the part not made yet blank", () => {
    expect(pickThumb(done, 99)).toBe(3);
    expect(pickThumb(part, 5)).toBe(2);
    expect(pickThumb(part, 6 + THUMB_STEP)).toBe(3);
    expect(pickThumb(part, 6 + THUMB_STEP + 0.1)).toBe(-1);
    expect(pickThumb({ dir: "/c/a", times: [] }, 0)).toBe(-1);
  });
  it("withProgress grows a partial set and never replaces a finished or failed one", () => {
    const p1 = withProgress(undefined, { dir: "/c/a", times: [0, 2] });
    expect(p1).toEqual({ dir: "/c/a", times: [0, 2], partial: true });
    const p2 = withProgress(p1, { dir: "/c/a", times: [0, 2, 4] });
    expect(p2?.times).toEqual([0, 2, 4]);
    expect(withProgress(p2, { dir: "/c/a", times: [0, 2] })).toBe(p2); // 늦게 온 알림
    expect(withProgress(done, { dir: "/c/a", times: [0] })).toBe(done);
    expect(withProgress(null, { dir: "/c/a", times: [0] })).toBeNull();
    expect(withProgress(undefined, { dir: "/c/a", times: [] })).toBeUndefined();
  });
});
