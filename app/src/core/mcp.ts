/**
 * AI 에이전트용 MCP 도구의 화면 쪽 처리 (src-tauri/src/mcp.rs가 도구 목록과 연결을 맡는다).
 * 여기에는 상태를 에이전트가 읽기 좋은 모양으로 바꾸는 것과 인자 검사만 둔다. 실제 동작은 App.tsx.
 * 에이전트가 읽는 글이므로 오류 문구는 영어로 쓴다.
 */
import type { Job, Queue } from "./queue";
import { DEFAULT_SETTINGS, sanitizeSettings, type UiSettings } from "./editor";
import { learnedSpeed, projectDuration, remainingSec } from "./eta";

/** Rust가 보내는 `mcp-call` 이벤트 */
export interface McpCall {
  id: number;
  tool: string;
  args?: Record<string, unknown> | null;
}

/** 에이전트에게 그대로 보여 줄 오류 (잘못된 인자, 지금은 할 수 없는 일) */
export class McpError extends Error {}

export type Args = Record<string, unknown>;

export function optString(args: Args, key: string): string | undefined {
  const v = args[key];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "string" || !v.trim()) throw new McpError(`${key} must be a non-empty string.`);
  return v;
}

export function optAbsPath(args: Args, key: string): string | undefined {
  const v = optString(args, key);
  if (v !== undefined && !v.startsWith("/")) throw new McpError(`${key} must be an absolute path (starting with /).`);
  return v;
}

export function absPath(args: Args, key: string): string {
  const v = optAbsPath(args, key);
  if (v === undefined) throw new McpError(`${key} is required.`);
  return v;
}

export function absPaths(args: Args, key: string): string[] {
  const v = args[key];
  if (!Array.isArray(v) || !v.length) throw new McpError(`${key} must be a non-empty array of absolute paths.`);
  const bad = v.filter((p) => typeof p !== "string" || !p.startsWith("/"));
  if (bad.length) throw new McpError(`${key} must hold absolute paths only (bad: ${bad.map(String).slice(0, 3).join(", ")}).`);
  return v as string[];
}

export function optBool(args: Args, key: string): boolean {
  const v = args[key];
  if (v === undefined || v === null) return false;
  if (typeof v !== "boolean") throw new McpError(`${key} must be true or false.`);
  return v;
}

export function optObject(args: Args, key: string): Args | undefined {
  const v = args[key];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "object" || Array.isArray(v)) throw new McpError(`${key} must be an object.`);
  return v as Args;
}

const round = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d;
const iso = (ms: number | undefined) => (ms === undefined ? undefined : new Date(ms).toISOString());
const active = (j: Job) => j.status === "queued" || j.status === "running";

export interface JobView {
  id: string;
  name: string;
  status: Job["status"];
  /** 0~1 */
  progress: number;
  phase?: Job["phase"];
  note?: string;
  error?: string;
  output: string;
  lengthSec: number;
  /** 대기·진행 중인 작업의 남은 시간 추정 */
  etaSec?: number;
  createdAt?: string;
  startedAt?: string;
  finishedAt?: string;
}

export function jobView(j: Job, learned: { speed: number; analysis: number }, now: number): JobView {
  return {
    id: j.id,
    name: j.name,
    status: j.status,
    progress: j.status === "done" ? 1 : round(j.ratio, 3),
    ...(j.phase && j.status === "running" ? { phase: j.phase } : {}),
    ...(j.note ? { note: j.note } : {}),
    ...(j.error ? { error: j.error } : {}),
    output: j.project.output.path,
    lengthSec: round(projectDuration(j.project), 1),
    ...(active(j) ? { etaSec: Math.round(remainingSec(j, learned, now)) } : {}),
    createdAt: iso(j.createdAt),
    startedAt: iso(j.startedAt),
    finishedAt: iso(j.finishedAt),
  };
}

export function queueView(q: Queue, paused: boolean, now: number) {
  const learned = learnedSpeed(q);
  return { paused, jobs: q.map((j) => jobView(j, learned, now)) };
}

/** get_status용 큐 요약: 진행 중인 작업과 상태별 개수, 남은 작업 전체의 예상 시간 */
export function queueSummary(q: Queue, paused: boolean, now: number) {
  const learned = learnedSpeed(q);
  const count = (s: Job["status"]) => q.filter((j) => j.status === s).length;
  const running = q.find((j) => j.status === "running");
  return {
    paused,
    running: running ? jobView(running, learned, now) : null,
    queued: count("queued"),
    done: count("done"),
    failed: count("failed"),
    cancelled: count("cancelled"),
    etaSec: Math.round(q.filter(active).reduce((a, j) => a + remainingSec(j, learned, now), 0)),
  };
}

/** 설정 일부 바꾸기: 모르는 키와 받을 수 없는 값은 바꾸지 않고 rejected로 알린다 */
export function patchSettings(current: UiSettings, patch: Args): { settings: UiSettings; rejected: string[] } {
  const settings = sanitizeSettings({ ...current, ...patch });
  const rejected = Object.keys(patch).filter(
    (k) => !(k in DEFAULT_SETTINGS) || JSON.stringify(settings[k as keyof UiSettings]) !== JSON.stringify(patch[k]),
  );
  return { settings, rejected };
}
