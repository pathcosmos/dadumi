import { describe, expect, it } from "vitest";
import { recommend, type SystemInfo } from "./recommend";
import { capsOf, checkRows, modeProblem, withCheck, worstLevel, type CheckReport } from "./selfCheck";

const good: CheckReport = {
  osVersion: "26.1",
  ffmpegPath: "/App/Contents/Resources/bin/ffmpeg",
  bundled: true,
  ffmpegVersion: "ffmpeg version 8.0.1 Copyright (c) 2000-2026",
  ffmpegError: null,
  ffprobeOk: true,
  encoders: ["hevc_videotoolbox", "h264_videotoolbox", "libx265", "libx264", "aac"],
  hevcError: null,
  h264Error: null,
  vmafScore: 99.5,
  vmafError: null,
  outDir: "/Users/a/Movies/Dadumi",
  outError: null,
  outFreeBytes: 500 * 1024 ** 3,
};
const opts = { askEachTime: false, notification: true };
const info: SystemInfo = { chip: "Apple M4", cores: 10, memoryGb: 16, appleSilicon: true, hwHevc: true, hasVmaf: true };
const level = (r: CheckReport, id: string, o = opts) => checkRows(r, o).find((x) => x.id === id)?.level;

describe("환경 점검", () => {
  it("모두 정상이면 알림 안내(info) 말고는 전부 ok", () => {
    const rows = checkRows(good, opts);
    expect(worstLevel(rows.filter((r) => r.id !== "notify"))).toBe("ok");
    expect(worstLevel(rows)).toBe("info");
    expect(rows.find((r) => r.id === "ffmpeg")?.detail).toBe("앱에 포함됨 · 8.0.1");
    expect(rows.find((r) => r.id === "out")?.detail).toBe("쓰기 가능 · 남은 용량 500GB");
  });

  it("ffmpeg가 안 돌면 실패, 구형 macOS면 버전 안내, 나머지 항목은 생략", () => {
    const bad = { ...good, osVersion: "15.6", ffmpegVersion: null, ffmpegError: "dyld: Symbol not found\nAbort trap" };
    const rows = checkRows(bad, opts);
    const f = rows.find((r) => r.id === "ffmpeg")!;
    expect(f.level).toBe("fail");
    expect(f.detail).toContain("Abort trap");
    expect(f.hint).toContain("macOS 26 이상");
    expect(rows.some((r) => r.id === "hevc")).toBe(false);
    expect(checkRows({ ...bad, osVersion: "26.0" }, opts).find((r) => r.id === "ffmpeg")!.hint).toContain("다시 설치");
  });

  it("LGPL판(x265·x264 없음): 소프트웨어 2-pass만 막히고 경고는 아님", () => {
    const lgpl = { ...good, encoders: ["hevc_videotoolbox", "h264_videotoolbox", "aac"] };
    expect(level(lgpl, "sw")).toBe("info");
    expect(worstLevel(checkRows(lgpl, opts))).toBe("info");
    const c = capsOf(lgpl);
    expect(modeProblem({ encodeMode: "software", codec: "libx265" }, c)).toContain("x265");
    expect(modeProblem({ encodeMode: "fixed", codec: "libx264" }, c)).toContain("libx264");
    expect(modeProblem({ encodeMode: "auto", codec: "hevc_videotoolbox" }, c)).toBeNull();
  });

  it("하드웨어 HEVC가 목록엔 있지만 실제로 실패하면 H.264 하드웨어로 추천", () => {
    const r = { ...good, hevcError: "Error: cannot create compression session\n" };
    expect(level(r, "hevc")).toBe("warn");
    const c = capsOf(r);
    expect(modeProblem({ encodeMode: "auto", codec: "hevc_videotoolbox" }, c)).toContain("HEVC");
    expect(recommend(withCheck(info, r)).settings).toEqual({ encodeMode: "fixed", codec: "h264_videotoolbox" });
  });

  it("하드웨어·소프트웨어 인코더가 모두 없으면 실패", () => {
    const r = { ...good, encoders: ["aac"], hevcError: "없음", h264Error: "없음" };
    expect(level(r, "hevc")).toBe("fail");
    expect(recommend(withCheck(info, r)).summary).toContain("인코더가 없습니다");
  });

  it("VMAF가 안 되면 자동 화질 대신 고정 비트레이트", () => {
    const r = { ...good, vmafScore: null, vmafError: "No such filter: 'libvmaf'" };
    expect(level(r, "vmaf")).toBe("warn");
    expect(recommend(withCheck(info, r)).settings).toEqual({ encodeMode: "fixed", codec: "hevc_videotoolbox" });
    expect(modeProblem({ encodeMode: "auto", codec: "hevc_videotoolbox" }, capsOf(r))).toContain("VMAF");
  });

  it("출력 폴더: 쓰기 실패는 실패, 용량 부족은 경고, 매번 묻기는 안내", () => {
    expect(level({ ...good, outError: "쓸 수 없습니다: Permission denied" }, "out")).toBe("fail");
    expect(level({ ...good, outFreeBytes: 5 * 1024 ** 3 }, "out")).toBe("warn");
    expect(level(good, "out", { askEachTime: true, notification: true })).toBe("info");
  });

  it("macOS가 막은 출력 폴더는 시스템 설정 안내, 시작할 때 미룬 출력 폴더는 info", () => {
    const denied = checkRows({ ...good, outError: "쓸 수 없습니다: Operation not permitted (os error 1)" }, opts).find((r) => r.id === "out");
    expect(denied?.level).toBe("fail");
    expect(denied?.hint).toContain("파일 및 폴더");
    const other = checkRows({ ...good, outError: "쓸 수 없습니다: Read-only file system (os error 30)" }, opts).find((r) => r.id === "out");
    expect(other?.hint).toContain("다른 폴더");
    const deferred = checkRows({ ...good, outDir: "/Volumes/NAS/out", outError: null, outFreeBytes: null, outDeferred: true }, opts).find((r) => r.id === "out");
    expect(deferred?.level).toBe("info");
    expect(deferred?.detail).toContain("/Volumes/NAS/out");
  });

  it("알림이 꺼져 있으면 안내, 시스템 설치본 ffmpeg는 경고, AAC 없으면 경고", () => {
    expect(level(good, "notify", { askEachTime: false, notification: false })).toBe("info");
    // macOS에서는 플러그인이 항상 "허용"이라고 답하므로 "허용됨"으로 보이지 않고 시스템 설정 안내만
    const n = checkRows(good, opts).find((r) => r.id === "notify");
    expect(n?.level).toBe("info");
    expect(n?.hint).toContain("시스템 설정");
    expect(checkRows(good, { askEachTime: false, notification: null }).some((r) => r.id === "notify")).toBe(false);
    expect(level({ ...good, bundled: false }, "ffmpeg")).toBe("warn");
    expect(level({ ...good, encoders: ["hevc_videotoolbox", "h264_videotoolbox"] }, "aac")).toBe("warn");
  });
});
