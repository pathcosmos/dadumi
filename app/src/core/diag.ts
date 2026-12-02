/**
 * 화면(프런트) 예외 수집 (docs/stability-plan.md 1단계).
 * 잡지 못한 예외·Promise 거부·ErrorBoundary가 잡은 오류를 백엔드 로그(`log_event`)로 보낸다.
 * 같은 오류가 반복돼 로그를 채우지 않도록 분당 개수를 제한한다.
 */
import { invoke } from "@tauri-apps/api/core";

export type Level = "ERROR" | "WARN" | "INFO";
type Send = (level: Level, message: string) => unknown;

/** 어떤 값이든 사람이 읽을 한 덩어리 글로 (스택이 있으면 같이) */
export function formatError(e: unknown): string {
  if (e instanceof Error) return e.stack ? `${e.name}: ${e.message}\n${e.stack}` : `${e.name}: ${e.message}`;
  if (typeof e === "string") return e;
  try {
    return JSON.stringify(e) ?? String(e);
  } catch {
    return String(e);
  }
}

/** 분당 `limit`개까지만 보내고, 넘치면 첫 초과 때 한 번만 알린다 */
export function createLogger(send: Send, now: () => number = Date.now, limit = 30) {
  let windowStart = now();
  let count = 0;
  let warned = false;
  return (level: Level, message: string) => {
    const t = now();
    if (t - windowStart >= 60_000) {
      windowStart = t;
      count = 0;
      warned = false;
    }
    count++;
    if (count > limit) {
      if (!warned) {
        warned = true;
        try {
          void send("WARN", `화면 기록이 너무 많아 이 분 동안은 더 남기지 않습니다 (${limit}개 초과)`);
        } catch {
          /* 기록 실패는 무시 */
        }
      }
      return;
    }
    try {
      void send(level, message);
    } catch {
      /* 기록 실패는 무시 */
    }
  };
}

const send: Send = (level, message) => invoke("log_event", { level, message }).catch(() => undefined);

/** 앱 전체에서 쓰는 기록 함수 */
export const logEvent = createLogger(send);

/** 잡지 못한 예외와 거부된 Promise를 기록 (한 번만 설치) */
export function installGlobalHandlers(target: Pick<Window, "addEventListener"> = window, log = logEvent) {
  target.addEventListener("error", (ev) => {
    const e = ev as ErrorEvent;
    const where = e.filename ? ` (${e.filename}:${e.lineno}:${e.colno})` : "";
    log("ERROR", `window.onerror: ${e.error ? formatError(e.error) : e.message}${where}`);
  });
  target.addEventListener("unhandledrejection", (ev) => {
    log("ERROR", `unhandledrejection: ${formatError((ev as PromiseRejectionEvent).reason)}`);
  });
}
