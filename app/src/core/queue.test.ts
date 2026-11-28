import { describe, expect, it } from "vitest";
import { QueueRunner, type Backend, type ProgressEvent } from "./runner";
import * as Q from "./queue";
import { DEFAULT_OUTPUT, type Project } from "./project";

const proj = (name = "x"): Project => ({
  clips: [{ path: `/${name}.mp4`, duration: 600, segments: [] }],
  music: [],
  output: { ...DEFAULT_OUTPUT, path: `/${name}-out.mp4` },
});
const autoProj = (name = "x", cap = 60): Project => {
  const p = proj(name);
  p.output.autoQuality = { targetVmaf: 93, capMbps: cap };
  return p;
};

/** 가짜 백엔드. 화질 모델: vmaf = 60 + (q-36)*1.2, mbps = k*exp((q-36)/8) */
function fake(k = 1) {
  let cb: (e: ProgressEvent) => void = () => {};
  const started: { id: string; passes: string[][]; log: string | null; output: { part: string; final: string } }[] = [];
  const removedParts: string[] = [];
  const cancelled: string[] = [];
  const sizes = new Map<string, number>();
  const ffmpegCalls: string[][] = [];
  let saved = "[]";
  let lastQ = 0;
  let failEncode = false;
  let slow = false;
  const be: Backend = {
    render: async (id, passes, _t, log, output) => void started.push({ id, passes, log, output }),
    removePart: async (p) => void removedParts.push(p),
    cancel: async (id) => void cancelled.push(id),
    onProgress: (c) => ((cb = c), () => {}),
    load: async () => saved,
    save: async (j) => void (saved = j),
    runFfmpeg: async (_id, args) => {
      ffmpegCalls.push(args);
      if (slow) await tick(); // 실제처럼 시간이 걸리게 (취소 타이밍 테스트용)
      if (args.includes("-lavfi")) return { ok: true, output: `VMAF score: ${60 + (lastQ - 36) * 1.2}` };
      if (failEncode) return { ok: false, output: "encoder exploded" };
      lastQ = Number(args[args.indexOf("-q:v") + 1]);
      const dur = Number(args[args.indexOf("-t") + 1]);
      sizes.set(args[args.length - 1], ((k * Math.exp((lastQ - 36) / 8)) * dur * 1e6) / 8);
      return { ok: true, output: "" };
    },
    fileSize: async (p) => sizes.get(p) ?? 0,
    removeFile: async () => undefined,
    tempDir: async () => "/tmp/mc",
  };
  return {
    be, started, cancelled, ffmpegCalls, removedParts,
    emit: (e: ProgressEvent) => cb(e),
    failEncodes: () => (failEncode = true),
    makeSlow: () => (slow = true),
    get saved() { return saved; },
    set saved(v: string) { saved = v; },
  };
}
const tick = () => new Promise((r) => setTimeout(r, 0));
const settle = async () => { for (let i = 0; i < 5; i++) await tick(); };
/** 조건이 될 때까지 기다린다 (분석은 여러 비동기 단계를 거친다) */
const until = async (cond: () => boolean) => { for (let i = 0; i < 400 && !cond(); i++) await tick(); };

describe("QueueRunner", () => {
  it("한 번에 하나씩 순차 실행", async () => {
    const f = fake();
    const r = new QueueRunner(f.be);
    await r.init({ paused: false });
    await r.add(proj("a"), "a");
    await r.add(proj("b"), "b");
    await settle();
    expect(f.started).toHaveLength(1);
    const [a, b] = r.queue;
    expect([a.status, b.status]).toEqual(["running", "queued"]);
    f.emit({ jobId: a.id, ratio: 0.5, done: false, ok: true });
    await tick();
    expect(r.queue[0].ratio).toBe(0.5);
    f.emit({ jobId: a.id, ratio: 1, done: true, ok: true });
    await settle();
    expect(r.queue.map((j) => j.status)).toEqual(["done", "running"]);
    expect(f.started).toHaveLength(2);
  });

  it("실패는 에러 메시지를 남기고 다음 작업으로 진행, 재시도 가능", async () => {
    const f = fake();
    const r = new QueueRunner(f.be);
    await r.init({ paused: false });
    await r.add(proj("a"), "a");
    await r.add(proj("b"), "b");
    await settle();
    f.emit({ jobId: r.queue[0].id, ratio: 0, done: true, ok: false, error: "boom" });
    await settle();
    expect(r.queue[0]).toMatchObject({ status: "failed", error: "boom" });
    expect(r.queue[1].status).toBe("running");
    await r.retry(r.queue[0].id);
    expect(r.queue[0].status).toBe("queued");
  });

  it("실행 중 작업 취소 시 프로세스 종료를 요청하고 다음 작업 진행", async () => {
    const f = fake();
    const r = new QueueRunner(f.be);
    await r.init({ paused: false });
    await r.add(proj("a"), "a");
    await r.add(proj("b"), "b");
    await settle();
    const id = r.queue[0].id;
    await r.cancel(id);
    expect(f.cancelled).toEqual([id]);
    // 취소 직후 종료 이벤트가 와도 failed가 아니라 cancelled 유지
    f.emit({ jobId: id, ratio: 0, done: true, ok: false, error: "terminated" });
    await settle();
    expect(r.queue[0].status).toBe("cancelled");
    expect(r.queue[1].status).toBe("running");
  });

  it("대기 중 작업 취소/삭제/순서 변경", async () => {
    const f = fake();
    const r = new QueueRunner(f.be);
    await r.init({ paused: false });
    for (const n of ["a", "b", "c"]) await r.add(proj(n), n);
    await r.move(r.queue[2].id, -1);
    expect(r.queue.map((j) => j.name)).toEqual(["a", "c", "b"]);
    await r.cancel(r.queue[1].id);
    expect(r.queue[1].status).toBe("cancelled");
    await r.remove(r.queue[0].id); // 실행 중이라 삭제 불가
    expect(r.queue).toHaveLength(3);
  });

  it("저장 후 재시작하면 복원, 실행 중이던 작업은 failed로 복구", async () => {
    const f = fake();
    const r = new QueueRunner(f.be);
    await r.init({ paused: false });
    await r.add(proj("a"), "a");
    await r.add(proj("b"), "b");
    await settle();
    const r2 = new QueueRunner(f.be);
    await r2.init();
    // 다시 켜면 대기 작업은 저절로 시작하지 않고 "인코딩 시작"을 기다린다
    expect(r2.queue.map((j) => j.status)).toEqual(["failed", "queued"]);
    expect(r2.isPaused).toBe(true);
    expect(r2.queue[0].error).toContain("중단");
    await r2.setPaused(false);
    await settle();
    expect(r2.queue.map((j) => j.status)).toEqual(["failed", "running"]);
  });

  it("큐에 넣어도 바로 시작하지 않고, 시작하면 다 처리한 뒤 다시 멈춘다", async () => {
    const f = fake();
    const r = new QueueRunner(f.be);
    await r.init();
    await r.add(proj("a"), "a");
    await settle();
    expect(r.queue[0].status).toBe("queued");
    expect(f.started).toHaveLength(0);
    await r.setPaused(false);
    await settle();
    expect(r.queue[0].status).toBe("running");
    f.emit({ jobId: r.queue[0].id, ratio: 1, done: true, ok: true });
    await settle();
    expect(r.queue[0].status).toBe("done");
    expect(r.isPaused).toBe(true);
    await r.add(proj("b"), "b");
    expect(r.queue[1].status).toBe("queued");
  });

  it("손상된 큐 파일은 빈 큐로 시작", async () => {
    const f = fake();
    f.saved = "{not json";
    const r = new QueueRunner(f.be);
    await r.init({ paused: false });
    expect(r.queue).toEqual([]);
  });

  it("잘못된 프로젝트는 큐에 넣기 전에 거부", async () => {
    const r = new QueueRunner(fake().be);
    await r.init({ paused: false });
    await expect(r.add({ ...proj(), clips: [] }, "bad")).rejects.toThrow();
    expect(Q.nextQueued(r.queue)).toBeUndefined();
  });

  it("일시정지하면 다음 작업을 시작하지 않고, 재개하면 시작", async () => {
    const f = fake();
    const r = new QueueRunner(f.be);
    await r.init({ paused: false });
    await r.setPaused(true);
    await r.add(proj("a"), "a");
    await settle();
    expect(f.started).toHaveLength(0);
    expect(r.queue[0].status).toBe("queued");
    await r.setPaused(false);
    await settle();
    expect(f.started).toHaveLength(1);
    await r.add(proj("b"), "b");
    await r.setPaused(true);
    f.emit({ jobId: r.queue[0].id, ratio: 1, done: true, ok: true });
    await settle();
    expect(r.queue.map((j) => j.status)).toEqual(["done", "queued"]); // 진행 중이던 건 끝까지, 다음은 대기
  });

  it("측정하는 동안은 새 작업을 시작하지 않고, 측정은 하나씩 차례로 돈다", async () => {
    const f = fake();
    const r = new QueueRunner(f.be);
    await r.init({ paused: true });
    await r.add(proj("a"), "a");
    const order: string[] = [];
    let endFirst = () => {};
    const first = r.whileMeasuring(() => new Promise<void>((res) => { order.push("1 시작"); endFirst = () => { order.push("1 끝"); res(); }; }));
    const second = r.whileMeasuring(async () => void order.push("2 시작"));
    await r.setPaused(false); // 측정 중에 "인코딩 시작"을 눌러도
    await settle();
    expect(r.isMeasuring).toBe(true);
    expect(f.started).toHaveLength(0); // 기다린다
    expect(order).toEqual(["1 시작"]); // 두 번째 측정도 첫 번째가 끝날 때까지 기다린다
    endFirst();
    await first;
    await second;
    await settle();
    expect(order).toEqual(["1 시작", "1 끝", "2 시작"]);
    expect(r.isMeasuring).toBe(false);
    expect(f.started).toHaveLength(1); // 측정이 끝나면 미뤄 둔 작업을 시작
  });

  it("측정이 실패해도 다음 측정과 대기 작업은 이어진다", async () => {
    const f = fake();
    const r = new QueueRunner(f.be);
    await r.init({ paused: false });
    const bad = r.whileMeasuring(async () => { throw new Error("측정 실패"); });
    await r.add(proj("a"), "a");
    await expect(bad).rejects.toThrow("측정 실패");
    await expect(r.whileMeasuring(async () => 7)).resolves.toBe(7);
    await settle();
    expect(f.started).toHaveLength(1);
  });

  it("멈춘 측정은 정한 시간이 지나면 큐와 다음 측정을 놓아준다", async () => {
    const f = fake();
    const r = new QueueRunner(f.be);
    await r.init({ paused: false });
    void r.whileMeasuring(() => new Promise(() => {}), 30); // 끝나지 않는 측정
    await r.add(proj("a"), "a");
    await settle();
    expect(f.started).toHaveLength(0);
    let started2 = false;
    let end2 = () => {};
    const next = r.whileMeasuring(() => new Promise<string>((res) => { started2 = true; end2 = () => res("다음"); }), 1000);
    await new Promise((res) => setTimeout(res, 60));
    await settle();
    expect(started2).toBe(true); // 멈춘 측정 뒤의 측정도 시작된다
    expect(f.started).toHaveLength(0); // 다음 측정이 도는 동안은 여전히 기다림
    end2();
    await expect(next).resolves.toBe("다음");
    await settle();
    expect(r.isMeasuring).toBe(false);
    expect(f.started).toHaveLength(1);
  });

  it("init 전 상태 변경이 저장된 큐를 덮어쓰지 않는다", async () => {
    const f = fake();
    const r1 = new QueueRunner(f.be);
    await r1.init({ paused: true });
    await r1.add(proj("a"), "a");
    const saved = f.saved;
    const r2 = new QueueRunner(f.be);
    await r2.setPaused(true); // init 전에 호출해도
    expect(f.saved).toBe(saved); // 저장 파일은 그대로
    await r2.init({ paused: true });
    expect(r2.queue).toHaveLength(1);
    expect(f.started).toHaveLength(0); // 일시정지 상태로 시작하면 복원된 대기 작업도 시작 안 함
  });
});

describe("자동 화질 분석", () => {
  it("작업 시작 시 분석해 q를 정하고, 그 값으로 인코딩 명령을 만든다", async () => {
    const f = fake(1);
    const r = new QueueRunner(f.be);
    await r.init({ paused: false });
    await r.add(autoProj("a"), "a");
    await until(() => f.started.length === 1);
    expect(f.ffmpegCalls.length).toBeGreaterThan(0); // 샘플 인코딩 + VMAF
    const job = r.queue[0];
    expect(job.phase).toBe("encoding");
    expect(job.note).toContain("목표 달성");
    const q = job.project.output.vtQuality!;
    expect(q).toBe(64); // vmaf 93 = 60 + (q-36)*1.2 → q≈63.5 → 64
    expect(f.started[0].passes[f.started[0].passes.length - 1].join(" ")).toContain(`-q:v ${q}`);
  });

  it("비트레이트 상한에 걸리면 상한 안의 q를 쓰고 그 사실을 표시", async () => {
    const f = fake(3); // 같은 q에서 3배 큰 비트레이트
    const r = new QueueRunner(f.be);
    await r.init({ paused: false });
    await r.add(autoProj("a", 60), "a");
    await until(() => f.started.length === 1);
    const job = r.queue[0];
    expect(job.note).toContain("상한 60Mbps에 걸림");
    expect(job.project.output.vtQuality!).toBeLessThan(64);
  });

  it("분석을 이미 마친 작업(재시도)은 다시 분석하지 않는다", async () => {
    const f = fake(1);
    const r = new QueueRunner(f.be);
    await r.init({ paused: false });
    await r.add(autoProj("a"), "a");
    await until(() => f.started.length === 1);
    const calls = f.ffmpegCalls.length;
    f.emit({ jobId: r.queue[0].id, ratio: 0, done: true, ok: false, error: "x" });
    await settle();
    await r.retry(r.queue[0].id);
    await until(() => f.started.length === 2);
    expect(f.ffmpegCalls.length).toBe(calls);
  });

  it("샘플 인코딩이 실패하면 작업이 실패 처리되고 다음 작업으로 넘어간다", async () => {
    const f = fake(1);
    f.failEncodes();
    const r = new QueueRunner(f.be);
    await r.init({ paused: false });
    await r.add(autoProj("a"), "a");
    await r.add(proj("b"), "b");
    await until(() => r.queue[0].status === "failed");
    expect(r.queue[0].error).toContain("샘플 인코딩 실패");
    await until(() => f.started.length === 1);
    expect(r.queue[1].status).toBe("running");
  });

  it("분석 도중 취소하면 프로세스 종료를 요청하고 인코딩을 시작하지 않는다", async () => {
    const f = fake(1);
    f.makeSlow();
    const r = new QueueRunner(f.be);
    await r.init({ paused: false });
    await r.add(autoProj("a"), "a");
    await until(() => r.queue[0].phase === "analyzing" && f.ffmpegCalls.length > 0);
    await r.cancel(r.queue[0].id);
    await until(() => r.queue[0].finishedAt !== undefined);
    expect(f.cancelled).toHaveLength(1);
    expect(r.queue[0].status).toBe("cancelled");
    expect(f.started).toHaveLength(0);
  });

  it("고정 비트레이트 작업은 분석 없이 바로 인코딩", async () => {
    const f = fake();
    const r = new QueueRunner(f.be);
    await r.init({ paused: false });
    await r.add(proj("a"), "a");
    await until(() => f.started.length === 1);
    expect(f.ffmpegCalls).toHaveLength(0);
  });

  it("소프트웨어 2-pass 작업은 선행 패스와 로그 접두사를 함께 넘긴다", async () => {
    const f = fake();
    const r = new QueueRunner(f.be);
    await r.init({ paused: false });
    const p = proj("a");
    p.output = { ...p.output, codec: "libx265", multiPass: true };
    await r.add(p, "a");
    await until(() => f.started.length === 1);
    expect(f.started[0].passes).toHaveLength(2);
    expect(f.started[0].log).toMatch(/^\/tmp\/mc\/dadumi-/);
  });

  it("출력은 .part 임시 파일로 쓰고 최종 경로를 함께 넘긴다", async () => {
    const f = fake();
    const r = new QueueRunner(f.be);
    await r.init({ paused: false });
    await r.add(proj("a"), "a");
    await until(() => f.started.length === 1);
    expect(f.started[0].output).toEqual({ part: "/a-out.mp4.part", final: "/a-out.mp4" });
    const last = f.started[0].passes[f.started[0].passes.length - 1];
    expect(last[last.length - 1]).toBe("/a-out.mp4.part");
  });

  it("재시작 시 실행 중이던 작업의 미완성 .part를 지운다", async () => {
    const f = fake();
    const r = new QueueRunner(f.be);
    await r.init({ paused: false });
    await r.add(proj("a"), "a");
    await until(() => f.started.length === 1);
    // 같은 저장 내용으로 재시작
    const f2 = fake();
    f2.saved = f.saved;
    const r3 = new QueueRunner(f2.be);
    await r3.init({ paused: true });
    expect(f2.removedParts).toEqual(["/a-out.mp4.part"]);
    expect(r3.queue[0].status).toBe("failed");
  });

  it("분석 실패/취소 뒤에는 '분석 중' 메모가 남지 않는다", async () => {
    const f = fake(1);
    f.failEncodes();
    const r = new QueueRunner(f.be);
    await r.init({ paused: false });
    await r.add(autoProj("a"), "a");
    await until(() => r.queue[0].status === "failed");
    expect(r.queue[0].note).toBeUndefined();
  });

  it("재시작 복구 시 분석 진행 메모는 지우고 분석 결과 메모는 유지", () => {
    const base = { project: proj("a"), ratio: 0, createdAt: 0, status: "running" as const };
    const q = Q.recover([
      { ...base, id: "1", name: "a", note: "화질 분석 중… 시험 2회차" },
      { ...base, id: "2", name: "b", note: "자동 화질: q 48 · 예상 59Mbps" },
    ], 1);
    expect(q[0].note).toBeUndefined();
    expect(q[1].note).toContain("자동 화질");
    expect(q.every((j) => j.status === "failed")).toBe(true);
  });
});


describe("작업 출처", () => {
  it("넣을 때 준 출처를 작업에 남기고, 없으면 남기지 않는다", () => {
    const q = Q.enqueue([], proj("a"), "a", "1", 0, undefined, undefined, { kind: "each", project: "여행", batch: "b1", index: 2, count: 3, unit: "b.mp4" });
    expect(q[0].origin).toEqual({ kind: "each", project: "여행", batch: "b1", index: 2, count: 3, unit: "b.mp4" });
    expect(Q.enqueue([], proj("a"), "a", "1", 0)[0]).not.toHaveProperty("origin");
  });
  it("출처 한 줄", () => {
    expect(Q.originLabel(undefined)).toBeNull();
    expect(Q.originLabel({ kind: "join", project: "" })).toBeNull();
    expect(Q.originLabel({ kind: "join", project: "여행" })).toBe("여행 · 하나로 합치기");
    expect(Q.originLabel({ kind: "each", project: "여행", index: 2, count: 3, unit: "컴파운드 1" })).toBe("여행 · 클립마다 따로 2/3 · 컴파운드 1");
    expect(Q.originLabel({ kind: "each", project: "", index: 1, count: 2, unit: "a.mp4" })).toBe("클립마다 따로 1/2 · a.mp4");
  });
});
