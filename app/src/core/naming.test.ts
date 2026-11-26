import { describe, expect, it } from "vitest";
import { fileNameFromRule, sanitize, shotDate, uniquePath } from "./naming";
import { estimatedBytes, formatDuration, learnedSpeed, remainingSec } from "./eta";
import { DEFAULT_OUTPUT, type Project } from "./project";
import type { Job } from "./queue";

const ctx = (project = "", firstPath = "/v/VID_20261004_142213_036.mp4") => ({ project, firstPath, today: new Date(2026, 10, 26) });

describe("출력 파일명 규칙", () => {
  it("기본 규칙: 프로젝트 이름, 없으면 첫 파일 이름", () => {
    expect(fileNameFromRule("{name}_edit", ctx("제주 1일차"))).toBe("제주 1일차_edit.mp4");
    expect(fileNameFromRule("{name}_edit", ctx(""))).toBe("VID_20261004_142213_036_edit.mp4");
  });
  it("촬영 날짜와 오늘 날짜", () => {
    expect(fileNameFromRule("{date}_{project}", ctx("파리"))).toBe("2026-10-04_파리.mp4");
    expect(fileNameFromRule("{date}", ctx("", "/v/clip.mp4"))).toBe("2026-11-26.mp4");
    expect(shotDate("/a/2026-02-13 drive.mov")).toBe("2026-02-13");
    expect(shotDate("/a/VID_20261399_1.mp4")).toBeNull();
  });
  it("쓸 수 없는 문자 정리, 빈 규칙은 기본값, .mp4 중복 방지", () => {
    expect(fileNameFromRule("a/b:c", ctx())).toBe("a_b_c.mp4");
    expect(fileNameFromRule("  ", ctx("x"))).toBe("x_edit.mp4");
    expect(fileNameFromRule("{project}.mp4", ctx("x"))).toBe("x.mp4");
    expect(sanitize("..hidden")).toBe("hidden");
  });
  it("같은 이름이 있으면 _2, _3", () => {
    const taken = new Set(["/o/a.mp4", "/o/a_2.mp4"]);
    expect(uniquePath("/o/", "a.mp4", (p) => taken.has(p))).toBe("/o/a_3.mp4");
    expect(uniquePath("/o", "b.mp4", (p) => taken.has(p))).toBe("/o/b.mp4");
  });
});

const proj = (dur: number, auto = true): Project => ({
  clips: [{ path: "/a.mp4", duration: dur, segments: [] }],
  music: [{ path: "/m.mp3", duration: 10 }],
  output: { ...DEFAULT_OUTPUT, path: "/o.mp4", ...(auto ? { autoQuality: { targetVmaf: 93, capMbps: 60 } } : { videoBitrateMbps: 40 }) },
});
const job = (o: Partial<Job>): Job => ({ id: "1", name: "x", project: proj(600), status: "queued", ratio: 0, createdAt: 0, ...o });

describe("남은 시간과 예상 크기", () => {
  it("배운 속도: 완료 작업의 영상 길이 / 인코딩 시간", () => {
    const l = learnedSpeed([job({ status: "done", startedAt: 0, encodeStartedAt: 60_000, finishedAt: 360_000 })]); // 600초 영상을 300초에
    expect(l.speed).toBeCloseTo(2, 5);
    expect(l.analysis).toBeCloseTo(60, 5);
    expect(learnedSpeed([]).speed).toBe(1.8);
  });
  it("대기: 분석 + 길이/속도, 인코딩 중: 실제 진행률로", () => {
    const l = { speed: 2, analysis: 60 };
    expect(remainingSec(job({}), l, 0)).toBe(60 + 300);
    expect(remainingSec(job({ status: "running", phase: "encoding", encodeStartedAt: 0, ratio: 0.25 }), l, 100_000)).toBeCloseTo(300, 5);
    expect(remainingSec(job({ status: "done" }), l, 0)).toBe(0);
  });
  it("예상 크기: 자동 화질은 상한 기준 '최대', 고정은 비트레이트 기준", () => {
    const a = estimatedBytes(proj(100));
    expect(a.upTo).toBe(true);
    expect(Math.round(a.bytes / 1e6)).toBe(Math.round(((60 + 0.32) * 100) / 8)); // 약 754MB
    expect(estimatedBytes(proj(100, false)).upTo).toBe(false);
  });
  it("시간 표기", () => {
    expect(formatDuration(42)).toBe("42초");
    expect(formatDuration(600)).toBe("10분");
    expect(formatDuration(3900)).toBe("1시간 5분");
  });
});
