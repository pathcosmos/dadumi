/**
 * 안정성 3단계(docs/stability-plan.md): 손상된 큐 파일·프로젝트 파일·이전 버전 스키마를 받아도 앱이 죽지 않고,
 * 쓸 수 있는 부분은 살리며, 사람이 읽을 오류를 낸다.
 */
import { describe, expect, it } from "vitest";
import { QueueRunner, type Backend } from "./runner";
import { DEFAULT_OUTPUT, type Project } from "./project";
import * as Q from "./queue";
import { completeProject, parseProject, parseProjectDraft } from "./projectDoc";

const proj = (name: string): Project => ({
  clips: [{ path: `/${name}.mp4`, duration: 60, segments: [] }],
  music: [],
  output: { ...DEFAULT_OUTPUT, path: `/${name}-out.mp4` },
});

function backend(saved: string | (() => Promise<string>)) {
  const removed: string[] = [];
  const be: Backend = {
    render: async () => undefined,
    removePart: async (p) => void removed.push(p),
    cancel: async () => undefined,
    onProgress: () => () => undefined,
    load: typeof saved === "string" ? async () => saved : saved,
    save: async () => undefined,
    runFfmpeg: async () => ({ ok: true, output: "" }),
    fileSize: async () => 0,
    removeFile: async () => undefined,
    tempDir: async () => "/tmp/mc",
  };
  return { be, removed };
}

/** 정상 작업 하나를 저장 형식(JSON)으로 */
const goodJob = (name: string, status: Q.Job["status"] = "queued"): Q.Job => ({
  id: name,
  name,
  project: proj(name),
  status,
  ratio: 0,
  createdAt: 1,
});

describe("손상된 큐 파일", () => {
  for (const [label, text] of [
    ["빈 글", ""],
    ["null", "null"],
    ["객체", "{}"],
    ["숫자", "42"],
    ["잘린 JSON", '[{"id":"a","name":"x","project":{"clips":['],
    ["이진 쓰레기", "\u0000\u0001��"],
  ] as const) {
    it(`${label}: 빈 큐로 시작한다`, async () => {
      const r = new QueueRunner(backend(text).be);
      await r.init({ paused: true });
      expect(r.queue).toEqual([]);
    });
  }

  it("불러오기 자체가 실패해도 빈 큐로 시작한다", async () => {
    const r = new QueueRunner(backend(async () => Promise.reject(new Error("읽기 실패"))).be);
    await r.init({ paused: true });
    expect(r.queue).toEqual([]);
  });

  it("쓰레기 항목이 섞여 있어도 정상 작업은 살린다", async () => {
    const mixed = JSON.stringify([1, null, "x", [], { id: "a" }, { id: "b", project: {} }, goodJob("ok1"), { ...goodJob("noOutput"), project: { clips: [], music: [] } }, goodJob("ok2", "done")]);
    const r = new QueueRunner(backend(mixed).be);
    await r.init({ paused: true });
    expect(r.queue.map((j) => j.id)).toEqual(["ok1", "ok2"]);
  });

  it("실행 중이던 작업은 실패로 바꾸고 임시 파일을 지운다 (앱이 강제 종료된 뒤)", async () => {
    const b = backend(JSON.stringify([goodJob("run", "running"), goodJob("wait")]));
    const r = new QueueRunner(b.be);
    await r.init({ paused: true });
    expect(r.queue.map((j) => [j.id, j.status])).toEqual([["run", "failed"], ["wait", "queued"]]);
    expect(r.queue[0].error).toBeTruthy();
    expect(b.removed.length).toBe(1);
    expect(b.removed[0]).toContain("run-out");
  });
});

describe("손상된·오래된 프로젝트 파일", () => {
  const msg = (text: string) => {
    try {
      parseProjectDraft(text);
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  };

  it("JSON이 아니거나 Dadumi 파일이 아니면 사람이 읽을 오류", () => {
    for (const text of ["", "{", "null", "[]", "42", '"x"', "\u0000�", '{"app":"Other","version":1}', "<html></html>"]) {
      const m = msg(text);
      expect(m, JSON.stringify(text)).toBeTruthy();
      expect(m).not.toMatch(/undefined|TypeError|Unexpected token|JSON\.parse/);
    }
  });

  it("이전·미래 버전은 버전을 알려 주며 거부한다", () => {
    for (const v of [0, 2, 99, "1", null]) {
      const m = msg(JSON.stringify({ app: "Dadumi", version: v, clips: [] }));
      expect(m, String(v)).toBeTruthy();
    }
    expect(msg(JSON.stringify({ app: "MiniCut", version: 1, clips: [] }))).toBeNull(); // 예전 이름은 받는다
  });

  it("잘못된 클립·곡·구간·숫자에 던지지 않고 걸러낸다", () => {
    const bad = (clips: unknown, music: unknown = []) => JSON.stringify({ app: "Dadumi", version: 1, clips, music });
    expect(msg(bad("x"))).toBeTruthy();
    expect(msg(bad([null]))).toBeTruthy();
    expect(msg(bad([{ path: "상대/경로.mp4" }]))).toBeTruthy();
    expect(msg(bad([{ path: "/a.mp4", duration: -1 }]))).toBeTruthy();
    expect(msg(bad([{ path: "/a.mp4", duration: 1e999 }]))).toBeTruthy(); // JSON 1e999 → Infinity
    expect(msg(bad([{ path: "/a.mp4", segments: "all" }]))).toBeTruthy();
    // 구간의 이상한 값은 조용히 버린다
    const d = parseProjectDraft(bad([{ path: "/a.mp4", duration: 10, segments: [{ start: 5, end: 2 }, { start: -1, end: 3 }, { start: "a", end: 3 }, null, { start: 1, end: 2 }] }]));
    expect(d.clips[0].segments).toEqual([{ start: 1, end: 2 }]);
    // 이상한 곡은 목록에서 빠진다
    const m = parseProjectDraft(bad([], [null, { path: "x" }, { path: "/m.mp3", duration: -2 }, { path: "/ok.mp3", duration: 3 }]));
    expect(m.music.map((x) => x.path)).toEqual(["/ok.mp3"]);
  });

  it("깊게 중첩된 설정·낯선 키는 기본값으로 정리된다", () => {
    let deep: unknown = 1;
    for (let i = 0; i < 2000; i++) deep = { a: deep };
    const d = parseProjectDraft(JSON.stringify({ app: "Dadumi", version: 1, clips: [], settings: { resolution: deep, codec: { x: 1 }, evil: "x", encodeMode: "nope" } }));
    expect(d.settings).toBeTruthy();
  });

  it("원본 정보를 읽지 못한 클립은 failed로 알리고 던지지 않는다", async () => {
    const draft = parseProjectDraft(JSON.stringify({ app: "Dadumi", version: 1, clips: [{ path: "/gone.mp4" }, { path: "/here.mp4" }] }));
    const out = await completeProject(draft, async (p) => {
      if (p === "/gone.mp4") throw new Error("영상·음악 파일을 읽을 수 없습니다");
      return { duration: 5, width: 100, height: 100 } as never;
    });
    expect(out.failed).toEqual(["/gone.mp4"]);
    expect(out.doc.clips.map((c) => c.path)).toEqual(["/here.mp4"]);
  });

  it("앱이 저장한 파일은 그대로 읽힌다 (왕복)", () => {
    const text = JSON.stringify({ app: "Dadumi", version: 1, clips: [{ path: "/a.mp4", duration: 9, width: 1, height: 1 }] });
    expect(parseProject(text).clips[0].duration).toBe(9);
  });
});
