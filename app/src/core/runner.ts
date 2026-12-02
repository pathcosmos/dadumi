import { buildCommand, partPathFor } from "./buildCommand";
import { buildParallel, canSplit, type ParallelPlan } from "./parallel";
import { parseVmaf, pickSamples, sampleEncodeArgs, sampleVmafArgs, searchQuality, type Evaluation } from "./calibrate";
import * as Q from "./queue";
import type { Project } from "./project";
import { nsT } from "../i18n";

const t = nsT("engine");

export interface ProgressEvent {
  jobId: string;
  ratio: number;
  done: boolean;
  ok: boolean;
  error?: string | null;
}

/** Tauri 또는 테스트용 가짜 구현이 채운다 */
export interface Backend {
  /** passes를 순서대로 실행(마지막이 최종 출력). 진행률은 전체 패스에 걸쳐 0~1로 보고 */
  /** 성공하면 output.part를 output.final로 이름을 바꾸고, 실패/취소면 output.part를 삭제한다 */
  render(
    jobId: string,
    passes: string[][],
    totalDuration: number,
    passLogPrefix: string | null,
    output: { part: string; final: string },
    /** 동시 인코딩: 먼저 이 구간들을 동시에 인코딩하고, passes(이어 붙이기·음악)를 이어서 실행 */
    parallel?: ParallelPlan["stage"],
  ): Promise<void>;
  /** 앱이 비정상 종료돼 남은 임시 출력(.part)을 지운다 */
  removePart(path: string): Promise<void>;
  cancel(jobId: string): Promise<void>;
  onProgress(cb: (e: ProgressEvent) => void): () => void;
  load(): Promise<string>;
  save(json: string): Promise<void>;
  /** ffmpeg를 한 번 실행하고 끝날 때까지 기다린다 (화질 분석용). 출력은 stderr 끝부분 */
  runFfmpeg(jobId: string, args: string[]): Promise<{ ok: boolean; output: string }>;
  fileSize(path: string): Promise<number>;
  removeFile(path: string): Promise<void>;
  tempDir(): Promise<string>;
}

/**
 * 큐를 보관하고 한 번에 한 작업씩 순차 실행한다. 상태가 바뀔 때마다 저장하고 구독자에게 알린다.
 * 큐에 넣는다고 바로 시작하지 않는다: 사용자가 "인코딩 시작"을 누르면(setPaused(false)) 대기 작업을 차례로 처리하고,
 * 대기 작업이 다 끝나면 다시 멈춘 상태로 돌아가 다음에 넣는 작업도 시작을 기다린다.
 */
/** 측정 하나가 큐를 붙잡아 둘 수 있는 최대 시간 (기기 측정 약 20초, 큐에 넣을 때의 측정 10~20초) */
export const MEASURE_HOLD_MS = 120_000;

export class QueueRunner {
  private q: Q.Queue = [];
  private listeners = new Set<(q: Q.Queue) => void>();
  private off?: () => void;
  private seq = 0;
  private paused = true;
  private ranSinceStart = false;
  private ready = false; // init(큐 파일 로드) 전에는 저장하지 않는다 — 빈 큐로 덮어쓰기 방지
  private holds = 0;
  private measuring: Promise<unknown> = Promise.resolve();

  constructor(
    private be: Backend,
    private now: () => number = Date.now,
  ) {}

  get isPaused(): boolean {
    return this.paused;
  }

  /** 멈춤(true): 진행 중인 작업은 끝까지 두고 다음 작업을 시작하지 않는다. false = 인코딩 시작 */
  setPaused(v: boolean): Promise<void> {
    this.paused = v;
    return this.update((q) => q);
  }

  /**
   * 측정(기기 프로필, 큐에 넣을 때의 속도 측정)을 하나씩 차례로 돌리고, 도는 동안 새 작업을 시작하지 않는다.
   * 측정과 인코딩(또는 측정끼리)이 겹치면 측정값이 틀어지고(며칠씩 기억한다) 인코딩도 느려진다 (문서 13절).
   * 이미 돌고 있는 작업은 부르는 쪽에서 확인한다. 측정이 끝나면 미뤄 둔 작업을 시작한다.
   */
  whileMeasuring<T>(work: () => Promise<T>, maxMs = MEASURE_HOLD_MS): Promise<T> {
    this.holds++;
    let release!: () => void;
    const released = new Promise<void>((r) => (release = r));
    // 측정이 멈춰도(원본 디스크가 응답하지 않는 등) 큐와 다음 측정을 붙잡아 두지 않게, 시작하고 maxMs가 지나면 놓아준다
    const start = async () => {
      const t = setTimeout(release, maxMs);
      try {
        return await work();
      } finally {
        clearTimeout(t);
        release();
      }
    };
    const run = this.measuring.then(start, start);
    this.measuring = released;
    void released.then(() => {
      this.holds--;
      return this.update((q) => q);
    });
    return run;
  }

  /** 측정 중이라 대기 작업 시작을 미루고 있는지 */
  get isMeasuring(): boolean {
    return this.holds > 0;
  }

  get queue(): Q.Queue {
    return this.q;
  }

  subscribe(cb: (q: Q.Queue) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  async init(opts: { paused?: boolean } = {}): Promise<void> {
    if (opts.paused !== undefined) this.paused = opts.paused;
    try {
      const parsed = JSON.parse(await this.be.load());
      // 손상된 항목은 버리고 쓸 수 있는 작업은 살린다
      const loaded: Q.Queue = Array.isArray(parsed) ? parsed.filter(Q.isJobShape) : [];
      // 앱이 종료될 때 실행 중이던 작업의 미완성 임시 파일을 지운다
      for (const j of loaded.filter((x) => x.status === "running"))
        await this.be.removePart(partPathFor(j.project.output.path)).catch(() => undefined);
      this.q = Q.recover(loaded, this.now());
    } catch {
      this.q = []; // 손상된 파일은 빈 큐로 시작
    }
    this.off?.(); // StrictMode 등으로 init이 두 번 불려도 리스너는 하나만 유지
    this.off = this.be.onProgress((e) => this.update((q) => Q.applyProgress(q, e, this.now())));
    this.ready = true;
    await this.update((q) => q);
  }

  dispose(): void {
    this.off?.();
  }

  /** expectedSpeed: 큐에 넣을 때 이 Mac에서 잰 처리 속도(영상 초/실제 초) — 남은 시간 추정용 */
  add(project: Project, name: string, expectedSpeed?: number, speedKey?: string, origin?: Q.JobOrigin): Promise<void> {
    const id = `${this.now()}-${this.seq++}`;
    return this.update((q) => Q.enqueue(q, project, name, id, this.now(), expectedSpeed, speedKey, origin));
  }

  async cancel(id: string): Promise<void> {
    const wasRunning = this.q.find((j) => j.id === id)?.status === "running";
    await this.update((q) => Q.cancel(q, id, this.now()));
    if (wasRunning) await this.be.cancel(id);
  }

  retry = (id: string) => this.update((q) => Q.retry(q, id));
  remove = (id: string) => this.update((q) => Q.remove(q, id));
  move = (id: string, dir: -1 | 1) => this.update((q) => Q.move(q, id, dir));
  clearFinished = () => this.update((q) => Q.clearFinished(q));

  private async update(f: (q: Q.Queue) => Q.Queue): Promise<void> {
    this.q = f(this.q);
    this.pump();
    await this.commit();
  }

  private async commit(): Promise<void> {
    this.listeners.forEach((l) => l(this.q));
    if (!this.ready) return;
    try {
      await this.be.save(JSON.stringify(this.q));
    } catch {
      /* 저장 실패는 실행을 막지 않는다 */
    }
  }

  /** 실행 중인 게 없고 대기 작업이 있으면 하나 시작 (분석은 오래 걸리므로 기다리지 않고 분리 실행) */
  private pump(): void {
    if (this.paused || this.holds > 0 || Q.isBusy(this.q)) return;
    const next = Q.nextQueued(this.q);
    if (!next) {
      // 시작한 뒤 대기 작업을 다 처리했으면 다시 시작을 기다린다 (다음에 넣는 작업이 저절로 시작되지 않게)
      if (this.ranSinceStart) this.paused = true;
      this.ranSinceStart = false;
      return;
    }
    this.ranSinceStart = true;
    this.q = Q.markRunning(this.q, next.id, this.now());
    void this.runJob(next.id);
  }

  private isRunning(id: string): boolean {
    return this.q.find((j) => j.id === id)?.status === "running";
  }

  private async runJob(id: string): Promise<void> {
    try {
      let project = this.q.find((j) => j.id === id)!.project;
      const oq = project.output.autoQuality;
      if (oq && project.output.vtQuality === undefined) {
        this.q = Q.setJob(this.q, id, { phase: "analyzing", note: t("auto.preparing") });
        await this.commit();
        const choice = await this.calibrate(id, project);
        if (!this.isRunning(id)) return this.finishAborted(id); // 분석 중 취소됨
        project = { ...project, output: { ...project.output, vtQuality: choice.q } };
        const note =
          choice.reason === "floor"
            ? t("auto.floor", { q: choice.q, cap: oq.capMbps })
            : t(choice.reason === "cap" ? "auto.resultCap" : "auto.resultTarget", {
                q: choice.q, mbps: Math.round(choice.mbps ?? 0), vmaf: (choice.vmaf ?? 0).toFixed(1), cap: oq.capMbps,
              });
        this.q = Q.setJob(this.q, id, { project, note });
      }
      this.q = Q.setJob(this.q, id, { phase: "encoding", encodeStartedAt: this.now() });
      await this.commit();
      if (!this.isRunning(id)) return this.finishAborted(id);
      const tmpDir = await this.be.tempDir();
      const n = project.output.parallel ?? 1;
      if (n > 1 && canSplit(project.output)) {
        // 나눠서 동시에 인코딩 → 재인코딩 없이 이어 붙이며 음악을 넣는다 (결과는 한 번에 한 것과 같음)
        const plan = buildParallel(project, n, tmpDir, id);
        await this.be.render(id, [plan.mux], plan.totalDuration, null, { part: plan.partPath, final: plan.outputPath }, plan.stage);
      } else {
        const b = buildCommand(project, { tmpDir });
        await this.be.render(id, [...b.prePasses, b.args], b.totalDuration, b.passLogPrefix, { part: b.partPath, final: b.outputPath });
      }
    } catch (err) {
      if (!this.isRunning(id)) return this.finishAborted(id);
      this.q = Q.applyProgress(this.q, { jobId: id, ratio: 0, done: true, ok: false, error: String(err instanceof Error ? err.message : err) }, this.now());
      this.clearProgressNote(id);
      this.pump();
      await this.commit();
    }
  }

  /**
   * "분석 중…" 같은 진행 메모가 실패/취소 뒤에 남지 않게 지운다 (분석 결과 메모는 유지).
   * 언어와 상관없이 단계로 판단한다: 분석 단계(analyzing)의 메모는 진행 메모, 결과 메모는 encoding으로 바뀔 때 함께 붙는다.
   * 예전에 저장된 한국어 진행 메모도 지운다.
   */
  private clearProgressNote(id: string): void {
    const j = this.q.find((x) => x.id === id);
    if (j?.note && (j.phase === "analyzing" || j.note.startsWith("화질 분석"))) this.q = Q.setJob(this.q, id, { note: undefined });
  }

  /** 취소된 작업의 마무리: 종료 시각을 기록하고 다음 작업으로 */
  private async finishAborted(id: string): Promise<void> {
    this.q = Q.applyProgress(this.q, { jobId: id, ratio: 0, done: true, ok: false }, this.now());
    this.clearProgressNote(id);
    this.pump();
    await this.commit();
  }

  /** 샘플 몇 군데를 시험 인코딩해 목표 화질에 맞는 품질값을 찾는다 */
  private async calibrate(id: string, project: Project) {
    const o = project.output;
    const aq = o.autoQuality!;
    const samples = pickSamples(project);
    if (!samples.length) throw new Error(t("auto.noSamples"));
    const tmp = await this.be.tempDir();
    let tried = 0;
    const evaluate = async (q: number): Promise<Evaluation> => {
      tried++;
      let mb = 0;
      let vm = 0;
      for (const [i, s] of samples.entries()) {
        if (!this.isRunning(id)) throw new Error(t("auto.cancelled"));
        this.q = Q.setJob(this.q, id, { note: t("auto.progress", { tried, q, i: i + 1, n: samples.length }) });
        await this.commit();
        const out = `${tmp}/cal-${id}-${i}.mp4`;
        try {
          const enc = await this.be.runFfmpeg(id, sampleEncodeArgs(s, q, o, out));
          if (!enc.ok) throw new Error(t("auto.sampleEncodeFailed", { output: enc.output.slice(-300) }));
          mb += ((await this.be.fileSize(out)) * 8) / s.duration / 1e6;
          const cmp = await this.be.runFfmpeg(id, sampleVmafArgs(s, o, out));
          const v = parseVmaf(cmp.output);
          if (!cmp.ok || v === null) throw new Error(t("auto.vmafFailed", { output: cmp.output.slice(-300) }));
          vm += v;
        } finally {
          await this.be.removeFile(out).catch(() => undefined);
        }
      }
      return { mbps: mb / samples.length, vmaf: vm / samples.length };
    };
    return searchQuality({ evaluate, targetVmaf: aq.targetVmaf, capMbps: aq.capMbps });
  }
}
