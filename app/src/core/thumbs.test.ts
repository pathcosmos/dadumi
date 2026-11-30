import { describe, expect, it } from "vitest";
import { mergeRanges, needsQuick, pickThumb, stripTiles, THUMB_STEP, thumbIndex, thumbPath, usedRanges, withProgress, type ThumbSet } from "./thumbs";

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

describe("쓰는 구간 먼저", () => {
  it("파일마다 조각 앞뒤 여유를 붙여 합친 구간", () => {
    const clips = [
      { path: "/a.mp4", duration: 100, segments: [{ start: 10, end: 20 }, { start: 22, end: 30 }, { start: 97, end: 100 }] },
      { path: "/b.mp4", duration: 50, segments: [{ start: 0, end: 5 }] },
      { path: "/a.mp4", duration: 100, segments: [{ start: 60, end: 70 }] },
    ];
    expect(usedRanges(clips, 5)).toEqual({ "/a.mp4": [[5, 35], [55, 75], [92, 100]], "/b.mp4": [[0, 10]] });
  });

  it("mergeRanges: 겹치거나 맞닿으면 하나로, 빈 구간은 버린다", () => {
    expect(mergeRanges([[10, 20], [0, 5], [18, 30], [5, 6], [40, 40]])).toEqual([[0, 6], [10, 30]]);
  });

  it("needsQuick: 없거나, 만드는 중인데 그림 없는 구간을 쓰면", () => {
    const r: [number, number][] = [[10, 20], [50, 60]];
    expect(needsQuick(undefined, r)).toBe(true);
    expect(needsQuick(undefined, [])).toBe(false);
    expect(needsQuick(null, r)).toBe(false);
    expect(needsQuick({ dir: "/d", times: [1] }, r)).toBe(false);
    expect(needsQuick({ dir: "/d", times: [12], partial: true, covered: [[0, 30], [45, 70]] }, r)).toBe(false);
    expect(needsQuick({ dir: "/d", times: [12], partial: true, covered: [[0, 30]] }, r)).toBe(true);
  });

  it("만드는 중이면 그림이 있는 구간 안에서만 가장 가까운 그림", () => {
    const s: ThumbSet = { dir: "/d", times: [0, 2, 101, 107], files: ["0001.jpg", "0002.jpg", "q_101000.jpg", "q_107000.jpg"], partial: true, covered: [[0, 4], [100, 110]] };
    expect(pickThumb(s, 1.2)).toBe(1);
    expect(pickThumb(s, 50)).toBe(-1);
    expect(pickThumb(s, 105)).toBe(3);
    expect(thumbPath(s, 3)).toBe("/d/q_107000.jpg");
    // 다 만든 결과는 이름이 차례대로
    expect(thumbPath({ dir: "/d", times: [0, 2] }, 1)).toBe("/d/0002.jpg");
  });

  it("withProgress: 먼저 만든 그림이 섞인 알림도 그대로, 늦게 온 짧은 알림은 무시", () => {
    const quick: ThumbSet = { dir: "/d", times: [101, 107], files: ["q_101000.jpg", "q_107000.jpg"], partial: true, covered: [[100, 110]] };
    expect(withProgress(undefined, quick)).toEqual(quick);
    const more: ThumbSet = { dir: "/d", times: [0, 101, 107], files: ["0001.jpg", "q_101000.jpg", "q_107000.jpg"], partial: true, covered: [[0, 2], [100, 110]] };
    expect(withProgress(quick, more)).toEqual(more);
    expect(withProgress(more, quick)).toBe(more);
    const done: ThumbSet = { dir: "/d", times: [0, 2] };
    expect(withProgress(done, more)).toBe(done);
  });
});
