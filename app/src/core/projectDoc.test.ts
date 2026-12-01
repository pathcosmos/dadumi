import { describe, expect, it } from "vitest";
import * as E from "./editor";
import * as H from "./history";
import { completeProject, isProjectPath, makeDoc, parseProject, parseProjectDraft, projectNameFromPath, referencedPaths, serializeProject, withProjectExt } from "./projectDoc";

const clips = () => E.addSegment(E.addClip([], { path: "/v/a.mp4", duration: 100, width: 3840, height: 2160, fps: 59.94, fpsExpr: "60000/1001" }, "a"), "a", 10, 20);
const music = (): E.MusicItem[] => E.addMusic([], { path: "/m/1.mp3", duration: 30 }, "m");

describe("프로젝트 파일", () => {
  it("저장 → 불러오기 왕복이 같다", () => {
    const d = makeDoc("여행", clips(), music(), { ...E.DEFAULT_SETTINGS, quality: "high" });
    expect(parseProject(serializeProject(d))).toEqual(d);
  });
  it("설정이 일부 빠진 예전 파일도 기본값으로 채운다", () => {
    const raw = JSON.stringify({ app: "Dadumi", version: 1, name: "x", clips: [], music: [], settings: { quality: "high" } });
    const d = parseProject(raw);
    expect(d.settings.quality).toBe("high");
    expect(d.settings.encodeMode).toBe("auto");
  });
  it("결과 방식을 저장하고, 없던 예전 파일은 하나로 합치기", () => {
    const d = makeDoc("여행", clips(), music(), E.DEFAULT_SETTINGS, "each");
    expect(parseProject(serializeProject(d)).mode).toBe("each");
    const old = JSON.stringify({ app: "Dadumi", version: 1, name: "x", clips: [], music: [], settings: {} });
    expect(parseProject(old).mode).toBe("join");
    expect(parseProject(JSON.stringify({ ...JSON.parse(old), mode: "bad" })).mode).toBe("join");
  });
  it("시작곡 표시를 저장하고 읽는다", () => {
    const d = makeDoc("x", clips(), E.setFirstMusic(music(), "m"), E.DEFAULT_SETTINGS);
    expect(parseProject(serializeProject(d)).music[0].first).toBe(true);
  });
  it("잘못된 구간은 버리고 나머지는 살린다", () => {
    const raw = JSON.stringify({ app: "Dadumi", version: 1, name: "x", music: [], clips: [{ path: "/a.mp4", duration: 10, segments: [{ start: 5, end: 2 }, { start: 1, end: 3 }, { start: "x", end: 4 }] }] });
    expect(parseProject(raw).clips[0].segments).toEqual([{ start: 1, end: 3 }]);
  });
  it("ffmpeg에 들어가는 값은 모양을 검사한다 (조작한 프로젝트 파일)", () => {
    const bad = "30,metadata=mode=print:file=/tmp/x";
    const raw = (extra: object) => JSON.stringify({ app: "Dadumi", version: 1, name: "x", ...extra });
    const d = parseProject(raw({ music: [], clips: [{ path: "/a.mp4", duration: 10, segments: [], fpsExpr: bad }] }));
    expect("fpsExpr" in d.clips[0]).toBe(false);
    expect(parseProject(raw({ music: [], clips: [{ path: "/a.mp4", duration: 10, segments: [], fpsExpr: "30000/1001" }] })).clips[0].fpsExpr).toBe("30000/1001");
    // 원본은 절대 경로만 (프로토콜 주소·상대 경로는 받지 않음)
    expect(() => parseProject(raw({ music: [], clips: [{ path: "https://example.com/a.mp4", duration: 10, segments: [] }] }))).toThrow("클립 1");
    const m = parseProject(raw({ clips: [], music: [{ path: "concat:/a.mp3|/b.mp3", duration: 3 }, { path: "/m/1.mp3", duration: 3 }] })).music;
    expect(m.map((x) => x.path)).toEqual(["/m/1.mp3"]);
    // 설정: 타입·허용 값이 틀리면 기본값, 모르는 키는 버림
    const s = parseProject(raw({ clips: [], music: [], settings: { fps: bad, codec: "libx265 -vf x", colorStrength: "1,eq", quality: "high", lutPath: 3, outputDir: "/o", extra: 1 } })).settings;
    expect(s.fps).toBe("source");
    expect(s.codec).toBe(E.DEFAULT_SETTINGS.codec);
    expect(s.colorStrength).toBe(E.DEFAULT_SETTINGS.colorStrength);
    expect(s.lutPath).toBeNull();
    expect(s.quality).toBe("high");
    expect(s.outputDir).toBe("/o");
    expect("extra" in s).toBe(false);
  });
  it("형식 오류는 사람이 읽을 수 있는 메시지", () => {
    expect(() => parseProject("{bad")).toThrow("JSON");
    expect(() => parseProject(JSON.stringify({ app: "Other" }))).toThrow("Dadumi 프로젝트 파일이 아닙니다");
    expect(() => parseProject(JSON.stringify({ app: "Dadumi", version: 9 }))).toThrow("버전");
    expect(() => parseProject(JSON.stringify({ app: "Dadumi", version: 1, clips: [{ path: 1 }], music: [] }))).toThrow("클립 1");
  });
  it("이름/확장자/참조 경로", () => {
    expect(projectNameFromPath("/x/여행 1일차.dadumi")).toBe("여행 1일차");
    expect(withProjectExt("/x/a")).toBe("/x/a.dadumi");
    expect(withProjectExt("/x/a.dadumi")).toBe("/x/a.dadumi");
  });

  it("이전 이름(MiniCut)으로 만든 프로젝트도 연다", () => {
    const raw = JSON.stringify({ app: "MiniCut", version: 1, name: "예전", clips: [], music: [], settings: {} });
    const d = parseProject(raw);
    expect(d.app).toBe("Dadumi"); // 다시 저장하면 새 이름으로
    expect(d.name).toBe("예전");
    expect(isProjectPath("/x/a.minicut")).toBe(true);
    expect(isProjectPath("/x/a.DADUMI")).toBe(true);
    expect(isProjectPath("/x/a.mp4")).toBe(false);
    expect(projectNameFromPath("/x/여행.minicut")).toBe("여행");
    expect(withProjectExt("/x/a.minicut")).toBe("/x/a.minicut"); // 예전 파일은 그 이름 그대로 저장
    expect(referencedPaths(makeDoc("x", clips(), music(), E.DEFAULT_SETTINGS))).toEqual(["/v/a.mp4", "/m/1.mp3"]);
  });
});

describe("실행 취소 이력", () => {
  it("push/undo/redo, 새 편집은 다시 실행 목록을 지움", () => {
    let h = H.initHistory(0);
    h = H.push(h, 1);
    h = H.push(h, 2);
    h = H.undo(h);
    expect(h.present).toBe(1);
    expect(H.canRedo(h)).toBe(true);
    h = H.redo(h);
    expect(h.present).toBe(2);
    h = H.undo(H.undo(h));
    expect(h.present).toBe(0);
    expect(H.canUndo(h)).toBe(false);
    h = H.push(h, 5);
    expect(H.canRedo(h)).toBe(false);
  });
  it("같은 객체는 기록하지 않고, 개수 제한", () => {
    const o = { a: 1 };
    let h = H.initHistory(o);
    expect(H.push(h, o)).toBe(h);
    for (let i = 0; i < 150; i++) h = H.push(h, { a: i });
    expect(h.past.length).toBe(100);
  });
});

describe("구간 경계 수정과 원본 다시 연결", () => {
  it("구간을 늘리면 옆 구간과 합쳐지고, 너무 짧게 줄이면 무시", () => {
    let c = E.addSegment(clips(), "a", 30, 40);
    c = E.updateSegment(c, "a", 0, 10, 32); // 첫 구간을 30 너머로 늘림 → 합쳐짐
    expect(c[0].segments).toEqual([{ start: 10, end: 40 }]);
    expect(E.updateSegment(c, "a", 0, 10, 10.05)).toBe(c);
    expect(E.updateSegment(c, "a", 0, -5, 200)[0].segments).toEqual([{ start: 0, end: 100 }]);
  });
  it("다시 연결: 경로/길이를 바꾸고 구간은 유지, 짧아진 파일에서는 잘라냄", () => {
    let c = E.addSegment(clips(), "a", 60, 90);
    c = E.relinkClip(c, "a", { path: "/new/a.mp4", duration: 70 });
    expect(c[0]).toMatchObject({ path: "/new/a.mp4", name: "a.mp4", duration: 70 });
    expect(c[0].segments).toEqual([{ start: 10, end: 20 }, { start: 60, end: 70 }]);
  });
  it("파일명 제안은 프로젝트 이름 우선", () => {
    expect(E.suggestName(clips(), "제주 1일차")).toBe("제주 1일차_edit.mp4");
    expect(E.suggestName(clips(), " ")).toBe("a_edit.mp4");
  });
});

describe("파일별 색 스타일", () => {
  it("지정/해제, 같은 값이면 그대로(실행 취소 기록 안 남김), 저장 왕복", () => {
    let c = clips();
    c = E.setClipStyle(c, "a", "night");
    expect(c[0].colorStyle).toBe("night");
    expect(E.setClipStyle(c, "a", "night")).toBe(c);
    const d = makeDoc("x", c, [], E.DEFAULT_SETTINGS);
    expect(parseProject(serializeProject(d)).clips[0].colorStyle).toBe("night");
    c = E.setClipStyle(c, "a", undefined);
    expect("colorStyle" in c[0]).toBe(false);
    // 알 수 없는 값은 버린다
    const raw = JSON.stringify({ app: "Dadumi", version: 1, name: "x", music: [], clips: [{ path: "/a.mp4", duration: 10, segments: [], colorStyle: "weird" }] });
    expect(parseProject(raw).clips[0].colorStyle).toBeUndefined();
  });
  it("컴파운드 id 저장 왕복, 예전 파일(컴파운드 없음)도 열림", () => {
    const c = clips().map((x) => ({ ...x, compound: "k1" }));
    const back = parseProject(serializeProject(makeDoc("x", c, [], E.DEFAULT_SETTINGS)));
    expect(back.clips.every((x) => x.compound === "k1")).toBe(true);
    const raw = JSON.stringify({ app: "MiniCut", version: 1, name: "x", music: [], clips: [{ path: "/a.mp4", duration: 10, segments: [] }] });
    expect("compound" in parseProject(raw).clips[0]).toBe(false);
  });
});

describe("직접 쓴 프로젝트 파일 (경로만 있어도 됨)", () => {
  const raw = (o: object) => JSON.stringify({ app: "Dadumi", version: 1, ...o });
  const info = { duration: 20, width: 1920, height: 1080, fps: 30, fpsExpr: "30/1", hasAudio: true };

  it("경로만 있는 최소 파일을 받는다 (이름·설정·목록·구간은 기본값)", () => {
    const d = parseProjectDraft(raw({ clips: [{ path: "/v/a.mp4" }] }));
    expect(d.clips[0]).toMatchObject({ path: "/v/a.mp4", name: "a.mp4", segments: [] });
    expect(d.clips[0].duration).toBeUndefined();
    expect(d.music).toEqual([]);
    expect(d.mode).toBe("join");
    expect(d.settings).toEqual(E.DEFAULT_SETTINGS);
  });
  it("엄격한 parseProject는 길이 없는 클립을 오류로, 길이 없는 곡은 버린다", () => {
    expect(() => parseProject(raw({ clips: [{ path: "/v/a.mp4" }], music: [] }))).toThrow("클립 1");
    expect(parseProject(raw({ clips: [], music: [{ path: "/m/1.mp3" }] })).music).toEqual([]);
  });
  it("모양이 틀린 길이·구간은 오류", () => {
    expect(() => parseProjectDraft(raw({ clips: [{ path: "/v/a.mp4", duration: -1 }] }))).toThrow("클립 1");
    expect(() => parseProjectDraft(raw({ clips: [{ path: "/v/a.mp4", segments: "0-5" }] }))).toThrow("클립 1");
    expect(() => parseProjectDraft(raw({ clips: { path: "/v/a.mp4" } }))).toThrow("목록");
  });
  it("빠진 정보를 채우고, 같은 파일은 한 번만 읽고, 구간은 원본 길이 안으로", async () => {
    const d = parseProjectDraft(raw({
      clips: [{ path: "/v/a.mp4", segments: [{ start: 15, end: 30 }, { start: 2, end: 5 }, { start: 25, end: 28 }] }, { path: "/v/a.mp4" }],
      music: [{ path: "/m/1.mp3" }, { path: "/m/2.mp3", duration: 7 }],
    }));
    const seen: string[] = [];
    const { doc, failed, incomplete } = await completeProject(d, async (p) => {
      seen.push(p);
      return p.endsWith(".mp3") ? { duration: 12 } : info;
    });
    expect(failed).toEqual([]);
    expect(incomplete).toBe(true);
    expect(seen).toEqual(["/v/a.mp4", "/m/1.mp3"]);
    expect(doc.clips[0]).toMatchObject({ duration: 20, width: 1920, fps: 30, hasAudio: true });
    expect(doc.clips[0].segments).toEqual([{ start: 2, end: 5 }, { start: 15, end: 20 }]);
    expect(doc.music.map((m) => m.duration)).toEqual([12, 7]);
    // 완성된 프로젝트는 저장 → 엄격하게 읽기 왕복이 된다
    expect(parseProject(serializeProject(doc))).toEqual(doc);
  });
  it("읽지 못한 파일: 길이가 없으면 빼고 알리고, 있으면 그대로 둔다", async () => {
    const d = parseProjectDraft(raw({
      clips: [{ path: "/v/gone.mp4" }, { path: "/v/old.mp4", duration: 9 }, { path: "/v/ok.mp4" }],
      music: [{ path: "/m/gone.mp3" }],
    }));
    const { doc, failed } = await completeProject(d, async (p) => {
      if (p.endsWith("ok.mp4")) return info;
      throw new Error("no such file");
    });
    expect(doc.clips.map((c) => c.path)).toEqual(["/v/old.mp4", "/v/ok.mp4"]);
    expect(doc.clips[0].duration).toBe(9);
    expect(doc.music).toEqual([]);
    expect(failed.sort()).toEqual(["/m/gone.mp3", "/v/gone.mp4"]);
  });
  it("앱이 저장한 완전한 파일은 다시 읽지 않는다", async () => {
    const d = parseProjectDraft(serializeProject(makeDoc("x", clips(), music(), E.DEFAULT_SETTINGS)));
    let calls = 0;
    const r = await completeProject(d, async () => { calls++; return info; });
    expect(calls).toBe(0);
    expect(r.incomplete).toBe(false);
  });
});

