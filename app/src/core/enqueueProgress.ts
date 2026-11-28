/**
 * 큐에 넣는 과정의 진행 표시: 큐에 추가(⌘E)를 누른 뒤 작업이 큐에 들어가기까지(또는 방식 선택 창이 뜨기까지)
 * 거치는 단계와 각 단계의 경과·진행률. 속도를 직접 재면 10~20초, 기기 성능 측정이 돌고 있으면 그만큼 더 걸려서,
 * 무엇을 하고 있는지 보여 주지 않으면 멈춘 것처럼 보인다.
 */

export type StepId =
  /** 출력 파일 이름·위치 정하기 (매번 묻기면 저장 창) */
  | "target"
  /** 다른 측정(앱 시작 때의 기기 성능 측정 등)이 끝나기를 기다림. 측정은 하나씩만 돈다 */
  | "waitMeasure"
  /** 이 원본으로 한 번에 인코딩하는 속도를 직접 잼 (8초 분량) */
  | "probeSingle"
  /** 나눠 동시에 인코딩하는 속도를 직접 잼 (8초 분량 × n곳) */
  | "probeSplit"
  /** 원본 디코딩 속도 확인 (4초 분량) */
  | "decodeCheck"
  /** 원본 읽기 속도 확인 (1초 안팎) */
  | "readCheck"
  /** 출력 폴더 쓰기 속도 확인 (64MB, 1초 안팎) */
  | "writeCheck"
  /** 방식 선택 창에서 고르기를 기다림 */
  | "choose"
  /** 큐에 넣기 */
  | "add";

export interface Step {
  id: StepId;
  /** 기기 성능 측정을 기다림 (waitMeasure: 시작할 때 정해 둔다. 끝난 뒤에도 무엇을 기다렸는지 맞게 보이도록) */
  bench?: boolean;
  /** 나누는 개수 (probeSplit) */
  n?: number;
  /** 측정하는 영상 길이(초): 진행 정보로 진행률을 낼 수 있는 단계 */
  len?: number;
  /** 지금까지 처리한 영상 길이(초) */
  done?: number;
  startedAt?: number;
  endedAt?: number;
}

export type EnqueueStatus = "running" | "cancelling" | "done" | "cancelled" | "failed";

export interface EnqueueProgress {
  startedAt: number;
  status: EnqueueStatus;
  steps: Step[];
  endedAt?: number;
}

/** 진행 정보가 없는 단계의 보통 걸리는 시간(초) — "보통 N초"로 보여 준다 */
export const TYPICAL_SEC: Partial<Record<StepId, number>> = { waitMeasure: 20, readCheck: 1, writeCheck: 1 };

/** 진행 중 측정(ffmpeg)을 바로 멈출 수 있는 단계 */
export const KILLABLE: ReadonlySet<StepId> = new Set(["probeSingle", "probeSplit", "decodeCheck"]);

export const begin = (now: number): EnqueueProgress => ({ startedAt: now, status: "running", steps: [] });

export const current = (p: EnqueueProgress): Step | undefined => p.steps.find((s) => s.startedAt !== undefined && s.endedAt === undefined);

const same = (a: Step, b: Partial<Step> & { id: StepId }) => a.id === b.id && (a.n ?? 0) === (b.n ?? 0);

/** 앞으로 거칠 단계를 미리 알린다 (아직 없는 것만 끝에 붙인다) */
export function plan(p: EnqueueProgress, steps: (Partial<Step> & { id: StepId })[]): EnqueueProgress {
  const add = steps.filter((s) => !p.steps.some((x) => same(x, s))).map((s) => ({ ...s }));
  return add.length ? { ...p, steps: [...p.steps, ...add] } : p;
}

/** 단계 시작: 지금 단계를 끝내고, 예정된 같은 단계가 있으면 그것을, 없으면 새로 붙여 시작한다 */
export function start(p: EnqueueProgress, step: Partial<Step> & { id: StepId }, now: number): EnqueueProgress {
  let steps = p.steps.map((s) => (s.startedAt !== undefined && s.endedAt === undefined ? { ...s, endedAt: now } : s));
  const i = steps.findIndex((s) => s.startedAt === undefined && same(s, step));
  if (i >= 0) steps[i] = { ...steps[i], ...step, startedAt: now };
  else {
    // 예정 단계보다 앞에 끼워 넣는다 (기다림처럼 예정에 없던 단계)
    const firstPending = steps.findIndex((s) => s.startedAt === undefined);
    const s = { ...step, startedAt: now };
    steps = firstPending < 0 ? [...steps, s] : [...steps.slice(0, firstPending), s, ...steps.slice(firstPending)];
  }
  return { ...p, steps };
}

/** 측정 진행 정보: 처리한 영상 길이(초) */
export function tick(p: EnqueueProgress, t: number): EnqueueProgress {
  const c = current(p);
  if (!c?.len || !(t >= 0) || t <= (c.done ?? 0)) return p;
  return { ...p, steps: p.steps.map((s) => (s === c ? { ...s, done: t } : s)) };
}

/** 끝: 지금 단계를 끝내고, 거치지 않은 예정 단계는 지운다 */
export function finish(p: EnqueueProgress, status: Exclude<EnqueueStatus, "running" | "cancelling">, now: number): EnqueueProgress {
  const steps = p.steps.filter((s) => s.startedAt !== undefined).map((s) => (s.endedAt === undefined ? { ...s, endedAt: now } : s));
  return { ...p, status, steps, endedAt: now };
}

/** 진행률 0~1 (진행 정보가 있는 단계만) */
export const fraction = (s: Step): number | null => (s.len ? Math.min(1, Math.max(0, (s.done ?? 0) / s.len)) : null);

/** 남은 시간 어림(초): 진행률이 조금이라도 나온 뒤부터, 지금까지의 속도로 */
export function remainingSec(s: Step, now: number): number | null {
  const f = fraction(s);
  if (f === null || f < 0.05 || f >= 1 || s.startedAt === undefined) return null;
  const el = (now - s.startedAt) / 1000;
  return (el * (1 - f)) / f;
}

/** 걸린 시간(초) */
export const elapsedSec = (from: number | undefined, to: number) => (from === undefined ? 0 : Math.max(0, (to - from) / 1000));

/** 취소할 수 있는지: 진행 중이고 큐에 넣는 중이 아닐 때 (방식 선택 창은 창의 취소를 쓴다) */
export function cancellable(p: EnqueueProgress): boolean {
  const c = current(p);
  return p.status === "running" && c?.id !== "add" && c?.id !== "choose";
}

/** 사용자가 취소함 */
export class Cancelled extends Error {
  constructor() {
    super("cancelled");
    this.name = "Cancelled";
  }
}

/** 큐에 넣는 과정이 단계를 알리는 곳. step은 취소됐으면 Cancelled를 던진다 (단계가 바뀌는 자리가 곧 멈출 수 있는 자리) */
export interface EnqueueCtl {
  step(step: Partial<Step> & { id: StepId }): void;
  plan(steps: (Partial<Step> & { id: StepId })[]): void;
  readonly cancelled: boolean;
  /** 취소하면 Cancelled로 끝나는 약속: 다른 측정을 기다리는 동안에도 바로 그만둘 수 있게 함께 기다린다 */
  readonly aborted: Promise<never>;
}

/** 진행을 보여 주지 않을 때 (시험 모드 등) */
export const NO_CTL: EnqueueCtl = { step() {}, plan() {}, cancelled: false, aborted: new Promise<never>(() => {}) };

/** work를 기다리되 취소하면 바로 Cancelled로 끝낸다 (work는 뒤에서 마저 끝난다. 그 결과·오류는 버린다) */
export function unlessCancelled<T>(ctl: EnqueueCtl, work: Promise<T>): Promise<T> {
  work.catch(() => undefined);
  return Promise.race([work, ctl.aborted]);
}
