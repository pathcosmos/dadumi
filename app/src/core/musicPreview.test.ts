import { describe, expect, it } from "vitest";
import { layoutMusic } from "./musicLayout";
import { dbToGain, fadeAt, musicAt, previewLevels } from "./musicPreview";

describe("musicAt", () => {
  const { placements } = layoutMusic([10, 20], 45, true);
  it("finds the song and the position inside it", () => {
    expect(musicAt(placements, 0)).toEqual({ i: 0, at: 0 });
    expect(musicAt(placements, 9.5)).toEqual({ i: 0, at: 9.5 });
    expect(musicAt(placements, 10)).toEqual({ i: 1, at: 0 });
    expect(musicAt(placements, 31)).toEqual({ i: 2, at: 1 }); // second round starts the first song again
  });
  it("returns null where there is no music", () => {
    const short = layoutMusic([10], 30, false).placements;
    expect(musicAt(short, 12)).toBeNull();
    expect(musicAt([], 0)).toBeNull();
  });
});

describe("fadeAt", () => {
  it("ramps in from the start and out to the end like afade", () => {
    expect(fadeAt(0, 60, 2, 3)).toBe(0);
    expect(fadeAt(1, 60, 2, 3)).toBeCloseTo(0.5);
    expect(fadeAt(30, 60, 2, 3)).toBe(1);
    expect(fadeAt(58.5, 60, 2, 3)).toBeCloseTo(0.5);
    expect(fadeAt(60, 60, 2, 3)).toBe(0);
  });
  it("is flat without fades", () => {
    expect(fadeAt(0, 60, 0, 0)).toBe(1);
    expect(fadeAt(60, 60, 0, 0)).toBe(1);
  });
});

describe("previewLevels", () => {
  it("keeps levels at or below 100% as they are", () => {
    expect(previewLevels([0.8, 1], 0.5)).toEqual({ music: [0.8, 1], original: 0.5 });
  });
  it("scales everything down together when something is louder than 100%", () => {
    const r = previewLevels([2, 1], 0.5);
    expect(r.music).toEqual([1, 0.5]);
    expect(r.original).toBe(0.25);
  });
  it("converts dB", () => {
    expect(dbToGain(0)).toBe(1);
    expect(dbToGain(6)).toBeCloseTo(1.995, 3);
  });
});
