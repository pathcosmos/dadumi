import { describe, expect, it } from "vitest";
import { parseVmaf, pickSamples, sampleEncodeArgs, sampleVmafArgs, searchQuality, type Evaluation } from "./calibrate";
import { buildCommand } from "./buildCommand";
import { DEFAULT_OUTPUT, type Project } from "./project";

const proj = (): Project => ({
  clips: [
    { path: "/a.mp4", duration: 600, segments: [{ start: 10, end: 70 }, { start: 200, end: 260 }] },
    { path: "/b.mp4", duration: 100, segments: [] },
  ],
  music: [],
  output: { ...DEFAULT_OUTPUT, path: "/o.mp4" },
});

// 가짜 모델: q가 높을수록 화질/비트레이트 증가
const model = (k: number) => async (q: number): Promise<Evaluation> => ({ vmaf: 60 + (q - 36) * 1.2, mbps: k * Math.exp((q - 36) / 8) });

describe("pickSamples", () => {
  it("타임라인에서 고르게 3군데, 원본 구간 안에서 선택", () => {
    const s = pickSamples(proj());
    expect(s).toHaveLength(3);
    for (const x of s) expect(x.duration).toBeLessThanOrEqual(3);
    expect(s[0].path).toBe("/a.mp4");
    expect(s[0].start).toBeGreaterThanOrEqual(10);
    expect(s[2].path).toBe("/b.mp4");
  });
  it("짧은 영상도 처리", () => {
    const p = proj();
    p.clips = [{ path: "/s.mp4", duration: 5, segments: [] }];
    const s = pickSamples(p);
    expect(s.length).toBeGreaterThan(0);
    expect(s[0].duration).toBeLessThanOrEqual(5);
  });
});

describe("searchQuality", () => {
  it("목표 화질을 만족하는 가장 낮은 q (상한 여유)", async () => {
    const c = await searchQuality({ evaluate: model(5), targetVmaf: 90, capMbps: 1000 });
    expect(c.reason).toBe("target");
    expect(c.vmaf!).toBeGreaterThanOrEqual(90);
    const below = await model(5)(c.q - 1);
    expect(below.vmaf).toBeLessThan(90); // 한 단계 낮추면 목표 미달 = 최소 q
    expect(c.evaluations).toBeLessThanOrEqual(6);
  });
  it("상한에 걸리면 상한 안의 가장 높은 q", async () => {
    const c = await searchQuality({ evaluate: model(5), targetVmaf: 99, capMbps: 20 });
    expect(c.reason).toBe("cap");
    expect(c.mbps!).toBeLessThanOrEqual(20);
    const above = await model(5)(c.q + 1);
    expect(above.mbps).toBeGreaterThan(20);
  });
  it("가장 낮은 q도 상한을 넘으면 floor", async () => {
    const c = await searchQuality({ evaluate: model(500), targetVmaf: 90, capMbps: 10 });
    expect(c.reason).toBe("floor");
    expect(c.q).toBe(36);
  });
  it("쉬운 영상(낮은 비트레이트)은 낮은 q로 충분", async () => {
    const easy = await searchQuality({ evaluate: async (q) => ({ vmaf: 80 + (q - 36) * 0.8, mbps: 1 + (q - 36) * 0.2 }), targetVmaf: 90, capMbps: 60 });
    expect(easy.reason).toBe("target");
    expect(easy.q).toBeLessThan(52);
  });
});

describe("샘플 인자", () => {
  const o = { ...DEFAULT_OUTPUT, path: "/o.mp4", width: 3840, height: 2160 };
  const s = { path: "/a.mp4", start: 12.5, duration: 3 };
  it("인코딩 인자: 하드웨어 10bit 품질 모드, 입력 구간 지정", () => {
    const a = sampleEncodeArgs(s, 48, o, "/t.mp4");
    expect(a.join(" ")).toContain("-ss 12.5 -t 3 -i /a.mp4");
    expect(a.join(" ")).toContain("-c:v hevc_videotoolbox -q:v 48 -profile:v main10 -pix_fmt p010le");
    expect(a[a.length - 1]).toBe("/t.mp4");
  });
  it("VMAF 인자: 같은 필터로 원본을 맞추고 프레임 번호로 정렬", () => {
    const j = sampleVmafArgs(s, o, "/t.mp4").join(" ");
    expect(j).toContain("libvmaf");
    expect(j).toContain("setpts=N/");
    expect(j).toContain("out_range=limited");
  });
  it("VMAF 파싱", () => {
    expect(parseVmaf("... VMAF score: 93.4521\n")).toBeCloseTo(93.45, 2);
    expect(parseVmaf("error")).toBeNull();
  });
});

describe("buildCommand: 새 옵션", () => {
  it("vtQuality가 있으면 -q:v, 비트레이트 옵션은 없음, 10bit", () => {
    const p = proj();
    p.output.vtQuality = 47;
    const j = buildCommand(p).args.join(" ");
    expect(j).toContain("-q:v 47");
    expect(j).not.toContain("-b:v");
    expect(j).toContain("-profile:v main10 -pix_fmt p010le");
  });
  it("autoQuality만 있고 아직 분석 전이면 임시 품질값으로 검증 가능", () => {
    const p = proj();
    p.output.autoQuality = { targetVmaf: 93, capMbps: 60 };
    expect(buildCommand(p).args.join(" ")).toContain("-q:v 50");
  });
  it("소프트웨어 멀티패스: 선행 패스는 영상만, 로그 파일 지정, 정리용 접두사", () => {
    const p = proj();
    p.music = [{ path: "/m.mp3", duration: 500 }];
    p.output = { ...p.output, codec: "libx265", multiPass: true };
    const b = buildCommand(p);
    expect(b.prePasses).toHaveLength(1);
    const pre = b.prePasses[0].join(" ");
    expect(pre).toContain("-pass 1");
    expect(pre).toContain("-f null /dev/null");
    expect(pre).not.toContain("/m.mp3"); // 선행 패스에는 음악 입력이 없다
    expect(pre).not.toContain("[aout]");
    expect(b.args.join(" ")).toContain("-pass 2");
    expect(b.passLogPrefix).toMatch(/^\/tmp\/minicut-/);
  });
  it("하드웨어 코덱에 멀티패스를 켜면 경고하고 1-pass", () => {
    const p = proj();
    p.output.multiPass = true;
    const b = buildCommand(p);
    expect(b.prePasses).toEqual([]);
    expect(b.warnings.join()).toContain("멀티패스");
  });
});
