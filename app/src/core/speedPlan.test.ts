import { describe, expect, it } from "vitest";
import { DEFAULT_OUTPUT, type Project } from "./project";
import { applyOption, cacheKey, freshEntries, learn, makePlan, measure, mergeProbe, needsReprobe, PROBE_LEN, PROBE_MIN_SEC, speedSource, usesClear, type Measure, type SpeedSet } from "./speedPlan";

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
const set = (m: Record<number, number>, extra: Partial<SpeedSet[number]> = {}): SpeedSet =>
  Object.fromEntries(Object.entries(m).map(([n, speed]) => [n, { speed, at: 0, from: "model" as const, ...extra }]));

describe("인코딩 속도 제안", () => {
  it("맑은 날이 쓰이는지 (추천이 맑은 날을 고르거나 직접 지정)", () => {
    expect(usesClear(proj())).toBe(true);
    expect(usesClear(proj({}, { ...clear, sky: 0.1 }))).toBe(false);
    expect(usesClear(proj({ color: "none" }))).toBe(false);
  });

  it("동시 인코딩이 충분히 빠르면 기본 선택, 이어 붙이는 시간까지 계산", () => {
    const plan = makePlan(proj(), set({ 1: 2, 2: 3.5 }), 70, null, 500);
    const by = Object.fromEntries(plan.options.map((o) => [o.id, o]));
    expect(plan.best).toBe("parallel");
    expect(plan.split).toBe(2);
    expect(by.single.estSec).toBeCloseTo(70 + 300, 6);
    // 4.5GB 상한의 80% = 3.6GB를 500MB/s로 한 번 더 쓰기
    expect(by.parallel.estSec).toBeCloseTo(70 + 600 / 3.5 + (60e6 * 600 * 0.8) / 8 / 500e6, 6);
    expect(by.parallel.patch).toEqual({ parallel: 2 });
    expect(by.parallel.changesLook).toBe(false);
    expect(by["fixed-parallel"].estSec).toBeCloseTo(by.parallel.estSec - 70, 6);
    expect(plan.ask).toBe(true); // 고정 비트레이트가 70초 빠름
  });

  it("나누는 개수: 더 나눠도 5% 이상 빨라지지 않으면 적게 나눈다 (인코더 총량이 한계인 기기)", () => {
    expect(makePlan(proj(), set({ 1: 2.2, 2: 3.45, 3: 3.41 }), 70, null, 2000).split).toBe(2);
    expect(makePlan(proj(), set({ 1: 2.2, 2: 4.3, 3: 6.2 }), 70, null, 2000).split).toBe(3);
    // 인코더가 하나뿐인 기기: 나눠도 거의 같으면 한 번에
    const one = makePlan(proj(), set({ 1: 2.0, 2: 2.1, 3: 2.1 }), 70, null, 2000);
    expect(one.best).toBe("single");
  });

  it("끝난 작업의 실제 속도는 이어 붙이는 시간이 이미 들어 있어 다시 더하지 않는다", () => {
    const s: SpeedSet = { ...set({ 1: 2 }), 2: { speed: 3.2, at: 0, from: "job", inclJoin: true } };
    const plan = makePlan(proj(), s, 70, null, 5); // 쓰기가 느려도
    expect(plan.options.find((o) => o.id === "parallel")!.estSec).toBeCloseTo(70 + 600 / 3.2, 6);
  });

  it("NAS처럼 쓰기가 느리면 동시 인코딩의 이득이 사라져 한 번에 인코딩을 고른다", () => {
    expect(makePlan(proj(), set({ 1: 2, 2: 3.5 }), 70, null, 5).best).toBe("single");
  });

  it("임시 공간이 모자라거나 영상이 짧으면 나누지 않는다, 화면이 달라지는 선택지가 미미하면 묻지 않는다", () => {
    const plan = makePlan(proj({ autoQuality: undefined }, { ...clear, sky: 0.1 }), set({ 1: 2, 2: 3.5 }), 70, 1e9, 500);
    expect(plan.options.map((o) => o.id)).toEqual(["single"]);
    expect(plan.ask).toBe(false);
    const short = proj();
    short.clips[0].segments = [{ start: 0, end: 30 }];
    expect(makePlan(short, set({ 1: 2, 2: 3.5 }), 70, null, 500).split).toBe(1);
  });

  it("선택 적용: 자동 화질 끄기는 값을 지운다", () => {
    const p = proj();
    const plan = makePlan(p, set({ 1: 2 }), 70, null);
    const fixed = plan.options.find((o) => o.id === "fixed")!;
    expect("autoQuality" in applyOption(p, fixed).output).toBe(false);
    expect(applyOption(p, plan.options[0]).output).toEqual(p.output);
  });

  it("직접 측정: 방식마다 다른 위치를 재고, 동시 인코딩은 그 개수만큼 ffmpeg 하나에서 함께 돌린다", async () => {
    const calls: string[][][] = [];
    const m: Measure = { speed: async (runs) => (calls.push(runs), runs.length * 1.7), writeSpeed: async () => 400, freeSpace: async () => 1e12 };
    const s = await measure(proj(), m, 123, [2, 3]);
    expect(Object.fromEntries(Object.entries(s).map(([n, e]) => [n, e.speed]))).toEqual({ 1: 1.7, 2: 3.4, 3: 5.1 });
    expect(s[2]).toMatchObject({ from: "probe", at: 123 });
    // 나눠 인코딩은 실제와 같이 ffmpeg 하나에서 출력 여러 개로 잰다 (잰 속도 × 조각 수)
    expect(calls.map((c) => c.length)).toEqual([1, 1, 1]);
    const r3 = calls[2][0];
    const starts = r3.map((x, i) => (x === "-ss" ? r3[i + 1] : null)).filter(Boolean);
    expect(new Set(starts).size).toBe(3);
    expect(r3.filter((x) => x === "null")).toHaveLength(3);
    expect(calls[0].join(" ")).toContain("mergeplanes"); // 실제 설정(맑은 날 필터) 그대로 잰다
  });

  it("직접 측정: 측정 하나를 시작할 때마다 알리고, 알림이 던지면(취소) 거기서 멈춘다", async () => {
    let calls = 0;
    const m: Measure = { speed: async (runs) => (calls++, runs.length * 1.7), writeSpeed: async () => 400, freeSpace: async () => 1e12 };
    const steps: [number, number][] = [];
    await measure(proj(), m, 1, [2], (n, len) => void steps.push([n, len]));
    expect(steps).toEqual([[1, PROBE_LEN], [2, PROBE_LEN]]);
    calls = 0;
    const stop = measure(proj(), m, 1, [2], (n) => {
      if (n === 2) throw new Error("cancelled");
    });
    await expect(stop).rejects.toThrow("cancelled");
    expect(calls).toBe(1); // 나눠 재기는 시작하지 않았다
  });

  it("기억: 끝난 작업의 속도를 조건별로, 직접 잰 값은 14일·작업은 30일, 예상과 20% 넘게 다르면 다시 잰다", () => {
    const b = learn({}, "k", 2, 3.3, 1000);
    expect(b.k[2]).toEqual({ speed: 3.3, at: 1000, from: "job", inclJoin: true });
    expect(learn(b, "k", 1, 0, 2000)).toBe(b); // 말이 안 되는 값은 버린다
    const day = 864e5;
    const s: SpeedSet = { 1: { speed: 2, at: 0, from: "probe" }, 2: { speed: 3, at: 0, from: "job", inclJoin: true } };
    expect(Object.keys(freshEntries(s, 13 * day))).toEqual(["1", "2"]);
    expect(Object.keys(freshEntries(s, 20 * day))).toEqual(["2"]);
    expect(Object.keys(freshEntries(s, 31 * day))).toEqual([]);
    expect(needsReprobe(3.4, 3.0)).toBe(false);
    expect(needsReprobe(3.4, 2.5)).toBe(true);
    expect(needsReprobe(undefined, 2.5)).toBe(false);
  });

  it("직접 잰 값은 끝난 작업의 실제 속도를 덮어쓰지 않는다: 한 번에만 끝내 본 조건도 다음에는 둘로를 고를 수 있다", () => {
    // 외장 → 외장 6분: 한 번에 작업이 실제 2.69배로 끝남, 그 뒤 직접 측정은 한 번에 3.19 · 둘로 3.69
    const job: SpeedSet = { 1: { speed: 2.69, at: 5, from: "job", inclJoin: true } };
    const got: SpeedSet = { 1: { speed: 3.19, at: 9, from: "probe" }, 2: { speed: 3.69, at: 9, from: "probe" } };
    const m = mergeProbe(job, got);
    expect(m).toEqual({ 1: job[1], 2: got[2] });
    // 고정 비트레이트(화질 분석 없음). 15% 기준은 분석까지 포함한 전체 시간에 대한 비율이다 (14절에서 유지하기로 함)
    const p = proj({ path: "/Volumes/SSD/out/x.mp4", autoQuality: undefined });
    p.clips[0].segments = [{ start: 0, end: 360 }];
    expect(makePlan(p, m, 70, null, 288).best).toBe("parallel");
    // 직접 잰 값끼리는 새 값으로 바꾼다, 기록에 없는 개수는 더한다
    expect(mergeProbe({ 1: { speed: 2, at: 0, from: "probe" } }, got)).toEqual(got);
    // 덮어쓰지 않았다면 (예전) 한 번에 3.19 대 둘로 3.69로 한 번에를 골랐다
    expect(makePlan(p, got, 70, null, 288).best).toBe("single");
  });

  it("속도값의 출처: 긴 작업은 나눠 인코딩의 실제 값이 없으면 프로필 대신 직접 잰다 (인코딩 중이면 재지 않는다)", () => {
    const one: SpeedSet = { 1: { speed: 3.1, at: 0, from: "job", inclJoin: true } };
    const both: SpeedSet = { ...one, 2: { speed: 3.5, at: 0, from: "probe" } };
    const base = { busy: false, reprobe: false, hasProfile: true, known: {} as SpeedSet, splittable: true, duration: PROBE_MIN_SEC };
    // 긴 작업: 기록이 없거나 한 번에만 끝내 본 조건이면 직접 잰다, 나눠서 값도 있으면 그대로 쓴다
    expect(speedSource(base)).toBe("probe");
    expect(speedSource({ ...base, known: one })).toBe("probe");
    expect(speedSource({ ...base, known: both })).toBe("known");
    // 짧은 작업은 지금처럼 프로필로 (원본의 짧은 확인만)
    expect(speedSource({ ...base, duration: PROBE_MIN_SEC - 1 })).toBe("model");
    expect(speedSource({ ...base, duration: 80, known: one })).toBe("model");
    // 나눌 수 없는 작업은 길어도 프로필로 충분하다
    expect(speedSource({ ...base, splittable: false })).toBe("model");
    expect(speedSource({ ...base, splittable: false, known: one })).toBe("known");
    // 인코딩 중에는 재지 않고 프로필·기록만
    expect(speedSource({ ...base, busy: true })).toBe("model");
    expect(speedSource({ ...base, busy: true, known: both })).toBe("known");
    expect(speedSource({ ...base, busy: true, hasProfile: false, known: one })).toBe("known");
    // 이전 규칙: 프로필이 없으면 직접, 예상이 많이 틀렸으면 다시
    expect(speedSource({ ...base, hasProfile: false, duration: 80 })).toBe("probe");
    expect(speedSource({ ...base, reprobe: true, known: both })).toBe("probe");
  });

  it("조건 키: 크기·코덱·원본/출력 볼륨·맑은 날이 같을 때만 같은 기록을 쓴다", () => {
    expect(cacheKey(proj())).toBe(cacheKey(proj()));
    expect(cacheKey(proj())).not.toBe(cacheKey(proj({ path: "/Users/me/out.mp4" })));
  });
});
