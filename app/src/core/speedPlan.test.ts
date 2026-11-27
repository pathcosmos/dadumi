import { describe, expect, it } from "vitest";
import { DEFAULT_OUTPUT, type Project } from "./project";
import { applyOption, cacheKey, isFresh, makePlan, measure, usesClear, type Measure } from "./speedPlan";

const clear = { lo: 0.17, hi: 0.73, avg: 0.43, sat: 18.7, sky: 0.95 };
// 10분 4K 영상, 자동 화질(상한 60Mbps)
const proj = (over: Partial<Project["output"]> = {}, sky = clear): Project => ({
  clips: [{ path: "/Volumes/Card/a.mp4", duration: 900, segments: [{ start: 0, end: 600 }], colorStats: sky }],
  music: [],
  output: {
    ...DEFAULT_OUTPUT, path: "/Volumes/NAS/out/x.mp4", width: 3840, height: 2160, fps: 60000 / 1001, codec: "hevc_videotoolbox",
    color: "auto", colorStyle: "auto", colorStrength: 0.7, videoBitrateMbps: 60, autoQuality: { targetVmaf: 93, capMbps: 60 }, ...over,
  },
});

describe("인코딩 속도 제안", () => {
  it("맑은 날이 쓰이는지 (추천이 맑은 날을 고르거나 직접 지정)", () => {
    expect(usesClear(proj())).toBe(true);
    expect(usesClear(proj({}, { ...clear, sky: 0.1 }))).toBe(false);
    expect(usesClear(proj({ color: "none" }))).toBe(false);
  });

  it("동시 인코딩이 충분히 빠르면 결과가 같은 것 중 최선으로 기본 선택, 이어 붙이는 시간까지 계산", () => {
    const plan = makePlan(proj(), { single: 2, parallel: 3.5, singleV: 2.3, parallelV: 3.6, write: 500, at: 0 }, 70, null);
    const by = Object.fromEntries(plan.options.map((o) => [o.id, o]));
    expect(plan.best).toBe("parallel");
    expect(by.single.estSec).toBeCloseTo(70 + 300, 6);
    // 4.5GB 상한의 80% = 2.16GB를 500MB/s로 한 번 더 쓰기
    expect(by.parallel.estSec).toBeCloseTo(70 + 600 / 3.5 + (60e6 * 600 * 0.8) / 8 / 500e6, 6);
    expect(by.parallel.changesLook).toBe(false);
    expect(by["vivid-parallel"].patch).toEqual({ skipSkyBoost: true, parallel: 2 });
    expect(by["fixed-parallel"].estSec).toBeCloseTo(by.parallel.estSec - 70, 6);
    expect(plan.ask).toBe(true); // 고정 비트레이트가 70초 빠름
  });

  it("NAS처럼 쓰기가 느리면 동시 인코딩의 이득이 사라져 한 번에 인코딩을 고른다", () => {
    const plan = makePlan(proj(), { single: 2, parallel: 3.5, write: 5, at: 0 }, 70, null);
    expect(plan.best).toBe("single");
  });

  it("임시 공간이 모자라면 동시 인코딩을 내지 않는다, 화면이 달라지는 선택지가 미미하면 묻지 않는다", () => {
    const plan = makePlan(proj({ autoQuality: undefined }, { ...clear, sky: 0.1 }), { single: 2, parallel: 3.5, write: 500, at: 0 }, 70, 1e9);
    expect(plan.options.map((o) => o.id)).toEqual(["single"]);
    expect(plan.ask).toBe(false);
  });

  it("선택 적용: 자동 화질 끄기는 값을 지운다", () => {
    const p = proj();
    const plan = makePlan(p, { single: 2, at: 0 }, 70, null);
    const fixed = plan.options.find((o) => o.id === "fixed")!;
    const q = applyOption(p, fixed);
    expect("autoQuality" in q.output).toBe(false);
    expect(applyOption(p, plan.options[0]).output).toEqual(p.output);
  });

  it("측정: 후보마다 다른 위치를 재고, 동시 인코딩은 두 위치를 함께 돌린다", async () => {
    const calls: string[][][] = [];
    const m: Measure = {
      speed: async (runs) => (calls.push(runs), runs.length === 2 ? 3.4 : 2),
      writeSpeed: async () => 400,
      freeSpace: async () => 1e12,
    };
    const s = await measure(proj(), m, 123);
    expect(s).toEqual({ single: 2, parallel: 3.4, singleV: 2, parallelV: 3.4, write: 400, at: 123 });
    const starts = calls.flat().map((r) => r[r.indexOf("-ss") + 1]);
    expect(new Set(starts).size).toBe(starts.length);
    expect(calls[2].join(" ")).not.toContain("huesaturation"); // 선명하게 후보
    expect(calls[0].join(" ")).toContain("huesaturation");
  });

  it("캐시: 같은 조건(크기·코덱·원본/출력 볼륨·맑은 날)일 때만, 14일까지", () => {
    expect(cacheKey(proj())).toBe(cacheKey(proj()));
    expect(cacheKey(proj())).not.toBe(cacheKey(proj({ path: "/Users/me/out.mp4" })));
    expect(isFresh({ single: 1, at: 0 }, 13 * 864e5)).toBe(true);
    expect(isFresh({ single: 1, at: 0 }, 15 * 864e5)).toBe(false);
  });
});
