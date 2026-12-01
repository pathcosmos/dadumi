import { describe, expect, it } from "vitest";
import * as E from "./editor";
import { DEFAULT_OUTPUT } from "./project";
import { buildCommand } from "./buildCommand";

const mk = () => {
  let c = E.addClip([], { path: "/v/a.mp4", duration: 100 }, "a");
  c = E.addClip(c, { path: "/v/b.mov", duration: 20 }, "b");
  return c;
};

describe("editor", () => {
  it("같은 파일은 중복 추가되지 않는다", () => {
    expect(E.addClip(mk(), { path: "/v/a.mp4", duration: 1 }, "x")).toHaveLength(2);
  });
  it("구간은 정렬되고, 겹치면 합쳐진다", () => {
    let c = mk();
    c = E.addSegment(c, "a", 50, 60);
    c = E.addSegment(c, "a", 10, 20);
    c = E.addSegment(c, "a", 18, 30);
    expect(c[0].segments).toEqual([{ start: 10, end: 30 }, { start: 50, end: 60 }]);
  });
  it("범위는 클립 길이로 제한, 거꾸로 입력해도 처리, 너무 짧으면 무시", () => {
    let c = E.addSegment(mk(), "b", 25, 15);
    expect(c[1].segments).toEqual([{ start: 15, end: 20 }]);
    c = E.addSegment(c, "b", 1, 1.05);
    expect(c[1].segments).toHaveLength(1);
  });
  it("구간 삭제와 전체 해제", () => {
    let c = E.addSegment(E.addSegment(mk(), "a", 1, 5), "a", 10, 15);
    c = E.removeSegment(c, "a", 0);
    expect(c[0].segments).toEqual([{ start: 10, end: 15 }]);
    expect(E.clearSegments(c, "a")[0].segments).toEqual([]);
  });
  it("클립 순서 이동", () => {
    expect(E.moveClip(mk(), "b", -1).map((c) => c.id)).toEqual(["b", "a"]);
    expect(E.moveClip(mk(), "a", -1).map((c) => c.id)).toEqual(["a", "b"]);
  });
  it("타임라인: 구간 없는 클립은 전체, 오프셋 누적", () => {
    const c = E.addSegment(mk(), "a", 10, 20);
    const t = E.timeline(c);
    expect(t.total).toBe(30);
    expect(t.blocks.map((b) => [b.clipId, b.offset, b.length])).toEqual([["a", 0, 10], ["b", 10, 20]]);
  });
  it("toProject 결과가 명령 생성기를 통과하고 길이가 일치", () => {
    const c = E.addSegment(mk(), "a", 10, 20);
    const p = E.toProject(c, [], { ...DEFAULT_OUTPUT, path: "/o.mp4" });
    expect(buildCommand(p).totalDuration).toBe(E.timeline(c).total);
  });
  it("시간 표기", () => expect(E.formatTime(65.5)).toBe("1:05.50"));
  it("입력한 시각 읽기", () => {
    expect(E.parseTime("83.5")).toBe(83.5);
    expect(E.parseTime(" 1:23.5 ")).toBe(83.5);
    expect(E.parseTime("0:01:23.50")).toBe(83.5);
    expect(E.parseTime("1:05,25")).toBe(65.25);
    expect(E.parseTime(E.formatTime(65.5))).toBe(65.5);
    expect(E.parseTime(".5")).toBe(0.5);
    for (const bad of ["", "abc", "1:", ":5", "1.5:00", "1:2:3:4", "-3", "1e3"]) expect(E.parseTime(bad)).toBeNull();
  });
  it("숫자 입력칸 읽기", () => {
    expect(E.parseNumberInput("2.5", 0, 30)).toBe(2.5);
    expect(E.parseNumberInput("2,5", 0, 30)).toBe(2.5);
    expect(E.parseNumberInput("35", 0, 30)).toBe(30);
    expect(E.parseNumberInput("-1", 0, 30)).toBe(0);
    for (const bad of ["", " ", "abc", "1.2.3", "e"]) expect(E.parseNumberInput(bad, 0, 30)).toBeNull();
  });
});

describe("music", () => {
  it("같은 곡 반복 허용, 순서 이동, 삭제, 합계", () => {
    let m = E.addMusic([], { path: "/m/a.mp3", duration: 30 }, "1");
    m = E.addMusic(m, { path: "/m/a.mp3", duration: 30 }, "2");
    m = E.addMusic(m, { path: "/m/b.mp3", duration: 40 }, "3");
    expect(E.musicTotal(m)).toBe(100);
    expect(E.moveMusic(m, "3", -1).map((x) => x.id)).toEqual(["1", "3", "2"]);
    expect(E.removeMusic(m, "2").map((x) => x.id)).toEqual(["1", "3"]);
  });
});

describe("output settings", () => {
  const clips = E.addClip([], { path: "/v/a.mp4", duration: 10, width: 3840, height: 2160, fps: 60000 / 1001 }, "a");
  it("원본 해상도/fps는 첫 클립 기준", () => {
    const o = E.resolveOutput(E.DEFAULT_SETTINGS, clips, "/o.mp4");
    expect([o.width, o.height]).toEqual([3840, 2160]);
    expect(o.fps).toBeCloseTo(59.94, 2);
  });
  it("프리셋은 짧은 변 기준, 비율 유지, 짝수", () => {
    expect(E.resolveSize("1080", { width: 3840, height: 2160 })).toEqual({ width: 1920, height: 1080 });
    expect(E.resolveSize("1080", { width: 2160, height: 3840 })).toEqual({ width: 1080, height: 1920 }); // 세로 영상
    expect(E.resolveSize("720", { width: 1000, height: 667 })).toEqual({ width: 1080, height: 720 });
  });
  it("fps를 직접 지정하면 그 값을 사용", () => {
    expect(E.resolveOutput({ ...E.DEFAULT_SETTINGS, fps: 30 }, clips, "/o.mp4").fps).toBe(30);
  });
  it("저장 파일명 제안", () => {
    expect(E.suggestName(clips)).toBe("a_edit.mp4");
    expect(E.suggestName([])).toBe("output_edit.mp4");
  });
  it("전체 흐름: 설정 → 프로젝트 → ffmpeg 인자", () => {
    const c = E.addSegment(clips, "a", 1, 5);
    const m = E.addMusic([], { path: "/m/a.mp3", duration: 30 }, "m");
    const p = E.toProject(c, E.toMusicRefs(m), E.resolveOutput(E.DEFAULT_SETTINGS, c, "/o.mp4"));
    const { args, totalDuration } = buildCommand(p);
    expect(totalDuration).toBe(4);
    expect(args[args.length - 1]).toBe("/o.mp4.part");
  });
});

describe("인코딩 방식 → 출력 설정", () => {
  const clips = E.addClip([], { path: "/v/a.mp4", duration: 10, width: 3840, height: 2160, fps: 60000 / 1001 }, "a");
  it("기본값은 자동 화질(균형: VMAF 93, 상한 60Mbps), 하드웨어 HEVC 10bit", () => {
    const o = E.resolveOutput(E.DEFAULT_SETTINGS, clips, "/o.mp4");
    expect(o.codec).toBe("hevc_videotoolbox");
    expect(o.autoQuality).toEqual({ targetVmaf: 93, capMbps: 60 });
    expect(o.tenBit).toBe(true);
    expect(o.multiPass).toBeUndefined();
  });
  it("고화질 단계", () => {
    const o = E.resolveOutput({ ...E.DEFAULT_SETTINGS, quality: "high" }, clips, "/o.mp4");
    expect(o.autoQuality).toEqual({ targetVmaf: 96, capMbps: 90 });
  });
  it("고정 비트레이트: 선택한 코덱과 비트레이트, 자동 분석 없음", () => {
    const o = E.resolveOutput({ ...E.DEFAULT_SETTINGS, encodeMode: "fixed", codec: "h264_videotoolbox", videoBitrateMbps: 45 }, clips, "/o.mp4");
    expect(o).toMatchObject({ codec: "h264_videotoolbox", videoBitrateMbps: 45 });
    expect(o.autoQuality).toBeUndefined();
  });
  it("소프트웨어: x265 2-pass", () => {
    const o = E.resolveOutput({ ...E.DEFAULT_SETTINGS, encodeMode: "software" }, clips, "/o.mp4");
    expect(o).toMatchObject({ codec: "libx265", multiPass: true });
    expect(o.autoQuality).toBeUndefined();
  });
  it("예전에 저장된 설정(encodeMode 없음)도 자동 화질로 동작", () => {
    const old = { resolution: "source", fps: "source", codec: "libx264", videoBitrateMbps: 40, audioBitrateKbps: 192, color: "auto", musicFadeOutSec: 3 } as unknown as E.UiSettings;
    expect(E.resolveOutput(old, clips, "/o.mp4").autoQuality).toBeDefined();
  });
});


describe("출력 fps를 원본과 정확히", () => {
  it("원본 fps는 r_frame_rate 분수 그대로 사용", () => {
    const c = E.addClip([], { path: "/a.mp4", duration: 10, width: 3840, height: 2160, fps: 60000 / 1001, fpsExpr: "60000/1001" }, "a");
    const o = E.resolveOutput(E.DEFAULT_SETTINGS, c, "/o.mp4");
    expect(o.fpsExpr).toBe("60000/1001");
    expect([o.width, o.height]).toEqual([3840, 2160]);
  });
  it("직접 고른 29.97/59.94는 정확한 분수로, 30은 그대로", () => {
    const c = E.addClip([], { path: "/a.mp4", duration: 10 }, "a");
    expect(E.resolveOutput({ ...E.DEFAULT_SETTINGS, fps: 59.94 }, c, "/o").fpsExpr).toBe("60000/1001");
    expect(E.resolveOutput({ ...E.DEFAULT_SETTINGS, fps: 30 }, c, "/o").fpsExpr).toBeUndefined();
  });
});

describe("시작곡 정하기", () => {
  const l = E.addMusic(E.addMusic(E.addMusic([], { path: "/1.mp3", duration: 10 }, "a"), { path: "/2.mp3", duration: 10 }, "b"), { path: "/3.mp3", duration: 10 }, "c");
  it("하나만 남고, 해제하면 없어진다", () => {
    const one = E.setFirstMusic(l, "b");
    expect(one.map((m) => !!m.first)).toEqual([false, true, false]);
    expect(E.setFirstMusic(one, "c").map((m) => !!m.first)).toEqual([false, false, true]);
    expect(E.setFirstMusic(one, null).some((m) => "first" in m)).toBe(false);
  });
  it("큐에 넣는 음악에도 표시가 따라간다", () => {
    expect(E.toMusicRefs(E.setFirstMusic(l, "c")).map((m) => !!m.first)).toEqual([false, false, true]);
  });
});
