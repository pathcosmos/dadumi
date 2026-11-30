import { describe, expect, it } from "vitest";
import { layoutMusic } from "./musicLayout";
import { CUT_LEAD, cutGain, cutPreview, seekAt, trackLevels } from "./trackPreview";

describe("cutPreview", () => {
  it("음악이 영상보다 길면 마지막 곡이 잘리는 곳을 10초 전부터", () => {
    // 곡 100초 + 80초, 영상 150초 → 2번 곡이 50초에서 잘림
    const l = layoutMusic([100, 80], 150, false);
    expect(cutPreview(l.placements, 3)).toEqual({ index: 1, from: 50 - CUT_LEAD, to: 50, fadeFrom: 47 });
  });

  it("반복해서 채우면 마지막 반복의 곡이 잘린다", () => {
    // 곡 60초 하나, 영상 150초 → 세 번째 반복이 30초에서 잘림
    const l = layoutMusic([60], 150, true);
    expect(cutPreview(l.placements, 0)).toEqual({ index: 0, from: 20, to: 30, fadeFrom: 30 });
  });

  it("음악이 영상보다 짧으면(잘리지 않으면) 없음", () => {
    expect(cutPreview(layoutMusic([60], 150, false).placements, 3)).toBeNull();
    expect(cutPreview([], 3)).toBeNull();
  });

  it("잘리는 곳이 곡 앞쪽이면 곡 처음부터, 페이드가 길면 페이드 처음부터", () => {
    const l = layoutMusic([100], 4, false);
    expect(cutPreview(l.placements, 3)).toEqual({ index: 0, from: 0, to: 4, fadeFrom: 1 });
    const l2 = layoutMusic([100], 50, false);
    expect(cutPreview(l2.placements, 15)).toEqual({ index: 0, from: 35, to: 50, fadeFrom: 35 });
  });
});

describe("cutGain", () => {
  const c = { index: 0, from: 40, to: 50, fadeFrom: 47 };
  it("페이드 전에는 1, 페이드 동안 직선으로 줄고, 잘리는 곳에서 0", () => {
    expect(cutGain(40, c)).toBe(1);
    expect(cutGain(47, c)).toBe(1);
    expect(cutGain(48.5, c)).toBeCloseTo(0.5);
    expect(cutGain(50, c)).toBe(0);
    expect(cutGain(55, c)).toBe(0);
  });
  it("페이드가 없으면 잘리는 곳까지 1", () => {
    const n = { index: 0, from: 40, to: 50, fadeFrom: 50 };
    expect(cutGain(49.9, n)).toBe(1);
    expect(cutGain(50, n)).toBe(0);
  });
});

describe("trackLevels", () => {
  it("크기 맞추기가 없으면 모두 1", () => {
    expect(trackLevels(["a", "b"], {})).toEqual([1, 1]);
  });
  it("1을 넘는 곡이 있으면 모두 같은 비율로 줄여 곡끼리의 차이를 지킨다", () => {
    const [a, b] = trackLevels(["a", "b"], { a: 6, b: -6 });
    expect(a).toBeCloseTo(1);
    expect(b / a).toBeCloseTo(10 ** (-12 / 20));
  });
  it("줄이기만 하는 곡은 그대로", () => {
    const [a] = trackLevels(["a"], { a: -6 });
    expect(a).toBeCloseTo(10 ** (-6 / 20));
  });
});

describe("seekAt", () => {
  it("누른 위치의 비율만큼 곡 안으로", () => {
    expect(seekAt(50, 200, 240)).toBe(60);
    expect(seekAt(-5, 200, 240)).toBe(0);
    expect(seekAt(500, 200, 240)).toBe(240);
    expect(seekAt(10, 0, 240)).toBe(0);
  });
});
