import { describe, expect, it } from "vitest";
import { buildCommand, matchesOutput, moovReserve, normFilter, outputFps, resolveSegments } from "./buildCommand";
import { DEFAULT_OUTPUT, type Project } from "./project";
import { layoutMusic } from "./musicLayout";
import * as E from "./editor";

const base = (): Project => ({
  clips: [
    { path: "/a.mp4", duration: 100, segments: [{ start: 10, end: 20 }, { start: 50, end: 55 }] },
    { path: "/b.mp4", duration: 30, segments: [] },
  ],
  music: [{ path: "/m1.mp3", duration: 20 }, { path: "/m2.mp3", duration: 30 }],
  output: { ...DEFAULT_OUTPUT, path: "/out.mp4" },
});

describe("원본이 이미 출력 규격이면 scale/pad를 건너뛴다", () => {
  const o = { ...DEFAULT_OUTPUT, path: "/out.mp4" }; // 3840x2160
  const fit = { width: 3840, height: 2160, colorRange: "tv" as const, sar: "1:1" };
  it("같은 크기·리미티드 레인지·1:1이면 건너뛰고, 하나라도 다르거나 모르면 맞춘다", () => {
    expect(matchesOutput(fit, o)).toBe(true);
    expect(matchesOutput({ ...fit, rotation: 180 }, o)).toBe(true);
    expect(matchesOutput(undefined, o)).toBe(false);
    expect(matchesOutput({ ...fit, colorRange: undefined }, o)).toBe(false); // 예전에 넣은 파일
    expect(matchesOutput({ ...fit, colorRange: "pc" }, o)).toBe(false); // 풀레인지 → 리미티드로 바꿔야 함
    expect(matchesOutput({ ...fit, width: 1920, height: 1080 }, o)).toBe(false);
    expect(matchesOutput({ ...fit, sar: "4:3" }, o)).toBe(false);
    expect(matchesOutput({ ...fit, rotation: -90 }, o)).toBe(false); // 세로로 돌아가 크기가 바뀜
  });
  it("필터 체인: 건너뛸 때도 fps·format은 그대로", () => {
    expect(normFilter(o, fit)).toBe("setsar=1,fps=29.97,format=yuv420p");
    expect(normFilter(o)).toMatch(/^scale=3840:2160:.*out_range=limited,pad=3840:2160:/);
  });
  it("필터 체인: 숫자 모양이 아닌 프레임레이트 식은 쓰지 않는다 (필터를 덧붙이지 못하게)", () => {
    expect(normFilter({ ...o, fpsExpr: "60000/1001" }, fit)).toBe("setsar=1,fps=60000/1001,format=yuv420p");
    const bad = "30,metadata=mode=print:file=/tmp/x";
    expect(normFilter({ ...o, fpsExpr: bad }, fit)).toBe("setsar=1,fps=29.97,format=yuv420p");
  });
  it("buildCommand: 클립마다 따로 판단", () => {
    const p = base();
    p.output.color = "none";
    p.clips[0] = { ...p.clips[0], ...fit };
    const g = buildCommand(p).args.join(" ");
    expect(g).toContain("[0:v]setpts=PTS-STARTPTS,setsar=1,");
    expect(g).toContain("[1:v]setpts=PTS-STARTPTS,setsar=1,");
    expect(g).toContain("[2:v]setpts=PTS-STARTPTS,scale=");
  });
  it("toProject가 원본 규격을 넘기고, 다시 연결하면 예전 파일의 규격은 지운다", () => {
    let clips = E.addClip([], { path: "/a.mp4", duration: 10, ...fit }, "a");
    expect(E.toProject(clips, [], o).clips[0]).toMatchObject(fit);
    clips = E.relinkClip(clips, "a", { path: "/b.mp4", duration: 10, width: 3840, height: 2160 });
    expect(clips[0].colorRange).toBeUndefined();
    expect(matchesOutput(E.toProject(clips, [], o).clips[0], o)).toBe(false);
  });
});

describe("buildCommand", () => {
  it("구간 합계를 영상 길이로 계산", () => {
    expect(buildCommand(base()).totalDuration).toBe(45); // 10+5+30
  });
  it("구간마다 입력을 만들고 음악 입력이 뒤에 온다", () => {
    const { args } = buildCommand(base());
    expect(args.filter((a) => a === "-i")).toHaveLength(5);
    expect(args[args.indexOf("-filter_complex") + 1]).toContain("[3:a]"); // 음악1 = 입력 인덱스 3
  });
  it("원본 오디오는 맵핑하지 않는다", () => {
    const { args } = buildCommand(base());
    const maps = args.flatMap((a, i) => (a === "-map" ? [args[i + 1]] : []));
    expect(maps).toEqual(["[vout]", "[aout]"]);
  });
  it("음악이 짧으면 경고", () => {
    const p = base();
    p.music = [{ path: "/m1.mp3", duration: 10 }];
    expect(buildCommand(p).warnings.join()).toContain("짧아");
  });
  it("색보정 none이면 normalize 없음", () => {
    const p = base();
    p.output.color = "none";
    expect(buildCommand(p).args.join(" ")).not.toContain("normalize");
  });
  it("범위 벗어난 구간은 에러", () => {
    expect(() => resolveSegments([{ path: "/a", duration: 10, segments: [{ start: 5, end: 99 }] }])).toThrow();
  });
  it("출력은 항상 리미티드 레인지(tv)로 태그", () => {
    const { args } = buildCommand(base());
    expect(args.join(" ")).toContain("-color_range tv");
    expect(args[args.indexOf("-filter_complex") + 1]).toContain("out_range=limited");
  });
  it("fpsExpr가 있으면 fps 필터에 분수 그대로", () => {
    const p = base();
    p.output.fpsExpr = "60000/1001";
    expect(buildCommand(p).args.join(" ")).toContain("fps=60000/1001,");
  });
  it("출력은 임시 .part 파일(mp4 형식 지정)로 쓴다", () => {
    const b = buildCommand(base());
    expect(b.partPath).toBe("/out.mp4.part");
    expect(b.outputPath).toBe("/out.mp4");
    expect(b.args.slice(-3)).toEqual(["-f", "mp4", "/out.mp4.part"]);
  });
  it("가위로 나눈(이어지는) 조각은 입력 하나로 합쳐 인코딩", () => {
    const p = base();
    p.clips[0].segments = [{ start: 10, end: 15 }, { start: 15, end: 20 }, { start: 50, end: 55 }];
    const b = buildCommand(p);
    // 영상 입력 3개(a 10~20, a 50~55, b 전체) + 음악 2개. 나뉜 10~15/15~20은 하나로 합쳐짐
    expect(b.args.filter((a) => a === "-i")).toHaveLength(5);
    expect(b.args.join(" ")).toContain("-ss 10 -t 10 -i /a.mp4");
    expect(b.totalDuration).toBe(45);
  });
  it("음악 반복 채우기: 짧은 음악을 영상 길이만큼 반복해 입력으로 넣는다", () => {
    const p = base(); // 영상 45초 (구간 10+5, b 30)
    p.music = [{ path: "/m1.mp3", duration: 10 }, { path: "/m2.mp3", duration: 8 }];
    p.output.musicRepeat = true;
    const b = buildCommand(p);
    const music = b.args.filter((a, i) => b.args[i - 1] === "-i" && a.endsWith(".mp3"));
    expect(music).toEqual(["/m1.mp3", "/m2.mp3", "/m1.mp3", "/m2.mp3", "/m1.mp3"]); // 10+8+10+8+(9 중 사용) = 45
    expect(b.warnings.join()).not.toContain("무음");
    expect(b.args[b.args.indexOf("-filter_complex") + 1]).toContain("concat=n=5:v=0:a=1");
  });
  it("반복을 끄면 무음 경고", () => {
    const p = base();
    p.music = [{ path: "/m1.mp3", duration: 10 }];
    p.output.musicRepeat = false;
    expect(buildCommand(p).warnings.join()).toContain("무음");
  });
  it("색 보정 자동: 클립마다 자기 통계로 만든 보정 필터를 이어 붙이기 전에 적용, normalize는 쓰지 않음", () => {
    const p = base();
    p.output.color = "auto";
    p.output.colorStrength = 1;
    p.clips[0].colorStats = { lo: 0.25, hi: 0.65, avg: 0.45, sat: 15 }; // 밋밋 → 보정
    p.clips[1].colorStats = { lo: 50 / 255, hi: 192 / 255, avg: 123 / 255, sat: 24.6 }; // 이미 목표 → 보정 없음
    const g = buildCommand(p).args[buildCommand(p).args.indexOf("-filter_complex") + 1];
    expect(g).not.toContain("normalize");
    const parts = g.split(";");
    expect(parts[0]).toContain("lutyuv=y=trunc(val*5324/4096)"); // a 첫 구간 (대비 1.3)
    expect(parts[1]).toContain("lutyuv=y=trunc(val*5324/4096)"); // a 둘째 구간 (같은 파일 = 같은 값)
    expect(parts[2]).not.toContain("lutyuv"); // b
  });
  it("색 분석 전 파일은 보정 없이 + 경고, LUT 모드는 lut3d", () => {
    const p = base();
    p.output.color = "auto";
    expect(buildCommand(p).warnings.join()).toContain("색 분석이 끝나지 않은 파일 2개");
    p.output.color = "lut";
    p.output.lutPath = "/luts/my look.cube";
    const g = buildCommand(p).args[buildCommand(p).args.indexOf("-filter_complex") + 1];
    expect(g).toContain("lut3d=file=/luts/my look.cube,scale=out_range=limited,format=yuv420p");
    p.output.lutPath = undefined;
    expect(buildCommand(p).warnings.join()).toContain("LUT 파일이 지정되지 않아");
  });
  it("색 스타일이 인코딩 필터에 반영 (선명하게 > 표준, 추천은 어두운 파일에 야간)", () => {
    const p = base();
    p.output.color = "auto";
    p.output.colorStrength = 1;
    p.clips[0].colorStats = { lo: 0.25, hi: 0.6, avg: 0.45, sat: 15 };
    p.clips[1].colorStats = { lo: 0.07, hi: 0.4, avg: 0.13, sat: 10 }; // 야간
    const graph = () => { const a = buildCommand(p).args; return a[a.indexOf("-filter_complex") + 1].split(";"); };
    p.output.colorStyle = "standard";
    const std = graph();
    p.output.colorStyle = "vivid";
    const viv = graph();
    expect(std[0]).not.toEqual(viv[0]);
    expect(viv[0]).toContain("u=trunc(val*5529/4096)"); // 채도 1.35
    p.output.colorStyle = "night";
    const night = graph();
    p.output.colorStyle = "auto";
    const auto = graph();
    expect(auto[2]).toEqual(night[2]); // 어두운 파일은 야간 스타일 (밝기를 올리지 않음)
    expect(auto[0]).toEqual(std[0]); // 밝은 파일은 표준과 같음
  });
  it("파일별 스타일 지정이 프로젝트 설정보다 우선, none이면 그 파일만 보정 없음(LUT 모드 포함)", () => {
    const p = base();
    p.output.color = "auto";
    p.output.colorStrength = 1;
    p.output.colorStyle = "standard";
    p.clips[0].colorStats = { lo: 0.25, hi: 0.6, avg: 0.45, sat: 15 };
    p.clips[1].colorStats = { lo: 0.25, hi: 0.6, avg: 0.45, sat: 15 };
    p.clips[1].colorStyle = "vivid";
    const g = () => { const a = buildCommand(p).args; return a[a.indexOf("-filter_complex") + 1].split(";"); };
    let parts = g();
    expect(parts[2]).toContain("u=trunc(val*5529/4096)"); // b만 선명하게 (채도 1.35)
    expect(parts[0]).not.toContain("u=trunc(val*5529/4096)");
    p.clips[1].colorStyle = "none";
    expect(g()[2]).not.toContain("lutyuv");
    p.output.color = "lut";
    p.output.lutPath = "/l.cube";
    parts = g();
    expect(parts[0]).toContain("lut3d");
    expect(parts[2]).not.toContain("lut3d");
  });
  it("컴파운드는 구성원 모두 같은 보정 값 (사용 길이로 가중 평균한 통계)", () => {
    const p = base();
    p.output.color = "auto";
    p.output.colorStrength = 1;
    p.output.colorStyle = "standard";
    p.clips[0].colorStats = { lo: 0.25, hi: 0.6, avg: 0.45, sat: 15 };
    p.clips[1].colorStats = { lo: 0.1, hi: 0.5, avg: 0.3, sat: 10 };
    const g = () => { const a = buildCommand(p).args; return a[a.indexOf("-filter_complex") + 1].split(";"); };
    const sep = g();
    expect(sep[0].split(",").pop()).not.toEqual(sep[2].split(",").pop());
    p.clips[0].compound = "k";
    p.clips[1].compound = "k";
    const parts = g();
    const cf = (x: string) => x.slice(x.indexOf("lutyuv")).replace(/\[v\d+\]$/, "");
    expect(cf(parts[0])).toEqual(cf(parts[1]));
    expect(cf(parts[0])).toEqual(cf(parts[2]));
    expect(cf(parts[0])).not.toEqual(cf(sep[0]));
    // 컴파운드 'none'이면 구성원 모두 보정 없음
    p.clips[0].colorStyle = "none";
    p.clips[1].colorStyle = "none";
    expect(g().slice(0, 3).some((x) => x.includes("lutyuv"))).toBe(false);
  });
  it("음악 페이드인·아웃을 따로: 0이면 페이드인 없음, 합이 영상보다 길면 비율대로 줄임", () => {
    const p = base(); // 영상 45초
    const graph = () => { const a = buildCommand(p).args; return a[a.indexOf("-filter_complex") + 1]; };
    p.output.musicFadeOutSec = 3;
    expect(graph()).not.toContain("afade=t=in");
    expect(graph()).toContain("afade=t=out:st=42:d=3");
    p.output.musicFadeInSec = 2;
    expect(graph()).toContain("atrim=0:45,afade=t=in:st=0:d=2,afade=t=out:st=42:d=3[aout]");
    p.output.musicFadeInSec = 60;
    p.output.musicFadeOutSec = 30; // 합 90초 > 45초 → 30초 + 15초
    expect(graph()).toContain("afade=t=in:st=0:d=30,afade=t=out:st=30:d=15");
  });
  it("색인(moov) 자리를 앞에 미리 잡는다: faststart로 파일을 다시 쓰지 않음, 프레임·오디오 수에 비례해 넉넉히", () => {
    const p = base(); // 45초, 음악 있음, 기본 fps 29.97
    const a = buildCommand(p).args;
    expect(a).not.toContain("+faststart");
    const i = a.indexOf("-moov_size");
    expect(i).toBeGreaterThan(0);
    expect(a.slice(i + 2, i + 4)).toEqual(["-f", "mp4"]);
    expect(Number(a[i + 1])).toBe(moovReserve(45, 30000 / 1001, true));
    // 34분 4K60: 10MB 남짓 (출력 15GB의 0.1% 미만), 실측 색인(샘플당 약 11바이트)의 4배 이상
    const big = moovReserve(2076.31, 60000 / 1001, true);
    expect(big).toBeGreaterThan((124454 + 97327) * 11 * 4);
    expect(big).toBeLessThan(12e6);
    expect(moovReserve(10, 30, false)).toBe(Math.ceil(((302 * 48 + 65536) / 4096)) * 4096);
    expect(outputFps({ fps: 59.94, fpsExpr: "60000/1001" })).toBeCloseTo(59.94006, 5);
  });
});


describe("음악 무작위 순서", () => {
  const proj = (seed?: number): Project => ({
    ...base(),
    music: [1, 2, 3, 4].map((i) => ({ path: `/m${i}.mp3`, duration: 7 })),
    output: { ...DEFAULT_OUTPUT, path: "/out.mp4", musicRepeat: true, ...(seed !== undefined ? { musicShuffle: seed } : {}) },
  });
  const inputs = (p: Project) => {
    const { args } = buildCommand(p);
    return args.flatMap((a, i) => (a === "-i" && args[i + 1].startsWith("/m") ? [args[i + 1]] : []));
  };
  it("seed가 있으면 섞은 순서로 음악 입력을 넣는다 (타임라인 배치와 같은 순서)", () => {
    const want = layoutMusic([7, 7, 7, 7], 45, true, 99).placements.map((x) => `/m${x.index + 1}.mp3`);
    expect(inputs(proj(99))).toEqual(want);
    expect(inputs(proj(99))).toEqual(inputs(proj(99)));
    expect(inputs(proj()).slice(0, 4)).toEqual(["/m1.mp3", "/m2.mp3", "/m3.mp3", "/m4.mp3"]);
  });
  it("시작곡이 있으면 첫 음악 입력이 그 곡이다 (무작위여도)", () => {
    const p = proj(99);
    p.music[2] = { ...p.music[2], first: true };
    expect(inputs(p)[0]).toBe("/m3.mp3");
    const q = proj();
    q.music[3] = { ...q.music[3], first: true };
    expect(inputs(q).slice(0, 4)).toEqual(["/m4.mp3", "/m1.mp3", "/m2.mp3", "/m3.mp3"]);
  });
  it("설정에서 무작위를 켰을 때만 출력에 seed가 들어간다", () => {
    const clips = E.addClip([], { path: "/a.mp4", duration: 10 }, "a");
    expect(E.resolveOutput({ ...E.DEFAULT_SETTINGS, musicSeed: 5 }, clips, "/o.mp4").musicShuffle).toBeUndefined();
    expect(E.resolveOutput({ ...E.DEFAULT_SETTINGS, musicShuffle: true, musicSeed: 5 }, clips, "/o.mp4").musicShuffle).toBe(5);
  });
});
