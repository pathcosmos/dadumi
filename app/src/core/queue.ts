import { buildCommand } from "./buildCommand";
import type { Project } from "./project";

export type JobStatus = "queued" | "running" | "done" | "failed" | "cancelled";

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
  finishedAt?: number;
}

export type Queue = Job[];

export function enqueue(q: Queue, project: Project, name: string, id: string, now: number, expectedSpeed?: number, speedKey?: string): Queue {
  buildCommand(project); // 검증: 잘못된 프로젝트는 큐에 넣기 전에 에러
  return [...q, { id, name, project, status: "queued", ratio: 0, createdAt: now, ...(expectedSpeed ? { expectedSpeed } : {}), ...(speedKey ? { speedKey } : {}) }];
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
      : { ...j, status: "failed", error: e.error ?? "알 수 없는 오류", finishedAt: now };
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

/** 앱 재시작 시: 실행 중이던 작업은 중단된 것이므로 실패 처리(재시도 가능) */
export const recover = (q: Queue, now: number): Queue =>
  q.map((j) =>
    j.status === "running"
      ? {
          ...j,
          status: "failed",
          error: "앱이 종료되어 중단됨",
          finishedAt: now,
          // "화질 분석 중…" 같은 진행 메모는 지운다 (분석 결과 메모는 유지)
          note: j.note?.startsWith("화질 분석") ? undefined : j.note,
        }
      : j,
  );

export const clearFinished = (q: Queue): Queue => q.filter((j) => j.status === "queued" || j.status === "running");
