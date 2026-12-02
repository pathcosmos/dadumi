import { buildCommand } from "./buildCommand";
import type { Project } from "./project";
import { nsT } from "../i18n";

const t = nsT("queue");

export type JobStatus = "queued" | "running" | "done" | "failed" | "cancelled";

/** 작업이 어디서 왔는지: 어느 프로젝트에서, 합치기로 넣었는지 클립마다 따로 넣은 묶음의 몇 번째인지 */
export interface JobOrigin {
  kind: "join" | "each";
  /** 프로젝트 이름 (저장 안 한 프로젝트면 비어 있음) */
  project: string;
  /** "each"로 한 번에 넣은 작업들이 함께 갖는 id */
  batch?: string;
  /** 묶음 안의 순서(1부터)와 개수 */
  index?: number;
  count?: number;
  /** 어느 클립에서 왔는지 (파일 이름 또는 "컴파운드 n") */
  unit?: string;
}

/** 큐 화면에 보여 줄 출처 한 줄 */
export function originLabel(o: JobOrigin | undefined): string | null {
  if (!o) return null;
  if (o.kind === "join") return o.project ? `${o.project} · ${t("origin.join")}` : null;
  const each = o.index && o.count ? t("origin.eachNumbered", { index: o.index, count: o.count }) : t("origin.each");
  return [o.project, each, o.unit].filter(Boolean).join(" · ");
}

export interface Job {
  id: string;
  name: string;
  /** 큐에 넣는 순간의 프로젝트 스냅샷 — 이후 편집 화면을 바꿔도 영향 없음 */
  project: Project;
  status: JobStatus;
  /** 0~1 */
  ratio: number;
  error?: string;
  /** 진행 단계 (자동 화질 분석 → 인코딩) */
  phase?: "analyzing" | "encoding";
  /** 분석 결과/진행 설명 (화면 표시용) */
  note?: string;
  createdAt: number;
  startedAt?: number;
  /** 인코딩(분석 뒤) 시작 시각 — 처리 속도 학습과 남은 시간 추정용 */
  encodeStartedAt?: number;
  /** 큐에 넣을 때 예상한 처리 속도(영상 초/실제 초). 있으면 남은 시간 추정에 쓴다 */
  expectedSpeed?: number;
  /** 속도를 기억할 조건 키 (speedPlan.cacheKey). 끝나면 실제 속도를 이 키로 기억한다 */
  speedKey?: string;
  /** 출처 (예전에 넣은 작업에는 없음) */
  origin?: JobOrigin;
  finishedAt?: number;
}

export type Queue = Job[];

export function enqueue(
  q: Queue, project: Project, name: string, id: string, now: number, expectedSpeed?: number, speedKey?: string, origin?: JobOrigin,
): Queue {
  buildCommand(project); // 검증: 잘못된 프로젝트는 큐에 넣기 전에 에러
  return [
    ...q,
    { id, name, project, status: "queued", ratio: 0, createdAt: now, ...(expectedSpeed ? { expectedSpeed } : {}), ...(speedKey ? { speedKey } : {}), ...(origin ? { origin } : {}) },
  ];
}

const patch = (q: Queue, id: string, f: (j: Job) => Job): Queue => q.map((j) => (j.id === id ? f(j) : j));

export const nextQueued = (q: Queue): Job | undefined => q.find((j) => j.status === "queued");
export const isBusy = (q: Queue): boolean => q.some((j) => j.status === "running");

export const markRunning = (q: Queue, id: string, now: number): Queue =>
  patch(q, id, (j) => ({ ...j, status: "running", ratio: 0, error: undefined, startedAt: now }));

export const setJob = (q: Queue, id: string, f: Partial<Job>): Queue => patch(q, id, (j) => ({ ...j, ...f }));

export function applyProgress(
  q: Queue,
  e: { jobId: string; ratio: number; done: boolean; ok: boolean; error?: string | null },
  now: number,
): Queue {
  return patch(q, e.jobId, (j) => {
    if (j.status !== "running" && j.status !== "cancelled") return j; // 늦게 도착한 이벤트 무시
    if (!e.done) return j.status === "running" ? { ...j, ratio: e.ratio } : j;
    if (j.status === "cancelled") return { ...j, finishedAt: now }; // 취소 요청 후 종료됨
    return e.ok
      ? { ...j, status: "done", ratio: 1, finishedAt: now }
      : { ...j, status: "failed", error: e.error ?? t("job.unknownError"), finishedAt: now };
  });
}

/** 대기 중이면 즉시 취소, 실행 중이면 cancelled로 표시(프로세스 종료는 러너가 요청) */
export const cancel = (q: Queue, id: string, now: number): Queue =>
  patch(q, id, (j) =>
    j.status === "queued" ? { ...j, status: "cancelled", finishedAt: now } : j.status === "running" ? { ...j, status: "cancelled" } : j,
  );

export const retry = (q: Queue, id: string): Queue =>
  patch(q, id, (j) =>
    j.status === "failed" || j.status === "cancelled"
      ? { ...j, status: "queued", ratio: 0, error: undefined, startedAt: undefined, finishedAt: undefined, encodeStartedAt: undefined }
      : j,
  );

export const remove = (q: Queue, id: string): Queue => q.filter((j) => j.id !== id || j.status === "running");

export function move(q: Queue, id: string, dir: -1 | 1): Queue {
  const i = q.findIndex((j) => j.id === id);
  const k = i + dir;
  if (i < 0 || k < 0 || k >= q.length || q[i].status !== "queued" || q[k].status !== "queued") return q;
  const c = [...q];
  [c[i], c[k]] = [c[k], c[i]];
  return c;
}

/** 저장된 큐의 항목이 작업으로 쓸 수 있는 모양인지 (손상된 파일의 쓰레기 항목을 거른다) */
export const isJobShape = (j: unknown): j is Job => {
  const x = j as Partial<Job> | null;
  if (!x || typeof x !== "object" || typeof x.id !== "string" || typeof x.status !== "string") return false;
  const p = x.project as Partial<Job["project"]> | undefined;
  return !!p && Array.isArray(p.clips) && Array.isArray(p.music) && !!p.output && typeof p.output.path === "string";
};

/** 앱 재시작 시: 실행 중이던 작업은 중단된 것이므로 실패 처리(재시도 가능) */
export const recover = (q: Queue, now: number): Queue =>
  q.map((j) =>
    j.status === "running"
      ? {
          ...j,
          status: "failed",
          error: t("job.interrupted"),
          finishedAt: now,
          // "화질 분석 중…" 같은 진행 메모는 지운다 (분석 결과 메모는 유지).
          // 분석 중(phase)이면 메모는 진행 메모다. phase가 없는 예전 큐는 한국어 문구로 알아본다
          note: j.phase === "analyzing" || j.note?.startsWith("화질 분석") ? undefined : j.note,
        }
      : j,
  );

export const clearFinished = (q: Queue): Queue => q.filter((j) => j.status === "queued" || j.status === "running");
