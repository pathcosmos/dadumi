import { describe, expect, it } from "vitest";
import { absPath, absPaths, McpError, optBool, optObject, patchSettings, queueSummary, queueView } from "./mcp";
import { DEFAULT_SETTINGS } from "./editor";
import { DEFAULT_OUTPUT, type Project } from "./project";
import type { Job } from "./queue";

const proj = (name: string, len = 100): Project => ({
  clips: [{ path: `/${name}.mp4`, duration: len, segments: [] }],
  music: [],
  output: { ...DEFAULT_OUTPUT, path: `/out/${name}.mp4` },
});
const job = (id: string, status: Job["status"], extra: Partial<Job> = {}): Job => ({
  id, name: id, project: proj(id), status, ratio: 0, createdAt: 1_000, ...extra,
});

describe("MCP 인자 검사", () => {
  it("절대 경로만 받는다", () => {
    expect(absPath({ path: "/a.dadumi" }, "path")).toBe("/a.dadumi");
    expect(() => absPath({}, "path")).toThrow(McpError);
    expect(() => absPath({ path: "a.dadumi" }, "path")).toThrow(/absolute/);
    expect(() => absPath({ path: 3 }, "path")).toThrow(/string/);
    expect(absPaths({ paths: ["/a.mp4", "/b.m4a"] }, "paths")).toEqual(["/a.mp4", "/b.m4a"]);
    expect(() => absPaths({ paths: [] }, "paths")).toThrow(/non-empty/);
    expect(() => absPaths({ paths: ["/a.mp4", "b.mp4"] }, "paths")).toThrow(/b\.mp4/);
  });

  it("참/거짓과 객체", () => {
    expect(optBool({}, "x")).toBe(false);
    expect(optBool({ x: true }, "x")).toBe(true);
    expect(() => optBool({ x: "yes" }, "x")).toThrow(McpError);
    expect(optObject({}, "s")).toBeUndefined();
    expect(() => optObject({ s: [1] }, "s")).toThrow(/object/);
  });
});

describe("설정 일부 바꾸기", () => {
  it("받을 수 있는 값만 바꾸고 나머지는 알린다", () => {
    const r = patchSettings(DEFAULT_SETTINGS, { resolution: "1080", musicFadeOutSec: 5, codec: "av1", bogus: 1, outputDir: null });
    expect(r.settings.resolution).toBe("1080");
    expect(r.settings.musicFadeOutSec).toBe(5);
    expect(r.settings.codec).toBe(DEFAULT_SETTINGS.codec);
    expect(r.rejected.sort()).toEqual(["bogus", "codec"]);
    // 다른 값은 그대로
    expect(r.settings.quality).toBe(DEFAULT_SETTINGS.quality);
  });
});

describe("큐 보기", () => {
  const q: Job[] = [
    job("a", "done", { ratio: 1, startedAt: 2_000, finishedAt: 60_000 }),
    job("b", "running", { ratio: 0.5, phase: "encoding", startedAt: 61_000, encodeStartedAt: 61_000 }),
    job("c", "queued"),
    job("d", "failed", { error: "disk full" }),
  ];

  it("작업마다 상태·진행·출력·남은 시간", () => {
    const v = queueView(q, false, 111_000);
    expect(v.paused).toBe(false);
    expect(v.jobs.map((j) => [j.id, j.status, j.progress])).toEqual([["a", "done", 1], ["b", "running", 0.5], ["c", "queued", 0], ["d", "failed", 0]]);
    expect(v.jobs[0].etaSec).toBeUndefined();
    // 50초에 반 → 50초 남음
    expect(v.jobs[1].etaSec).toBe(50);
    expect(v.jobs[1].phase).toBe("encoding");
    expect(v.jobs[2].etaSec).toBeGreaterThan(0);
    expect(v.jobs[3].error).toBe("disk full");
    expect(v.jobs[0].output).toBe("/out/a.mp4");
    expect(v.jobs[0].finishedAt).toBe(new Date(60_000).toISOString());
  });

  it("요약", () => {
    const s = queueSummary(q, true, 111_000);
    expect(s.running?.id).toBe("b");
    expect([s.queued, s.done, s.failed, s.cancelled]).toEqual([1, 1, 1, 0]);
    expect(s.etaSec).toBeGreaterThanOrEqual(50);
    expect(queueSummary([], true, 0)).toMatchObject({ running: null, queued: 0, etaSec: 0 });
  });
});
