import { useCallback, useEffect, useRef, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { AUTO_CHECK_DELAY_MS, dueForCheck, installProblem, type InstallProblem } from "../core/update";

export type UpdateState =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "none" }
  | { kind: "available"; update: Update }
  | { kind: "downloading"; update: Update; done: number; total: number | null }
  | { kind: "restarting"; update: Update }
  | { kind: "error"; message: string; problem: InstallProblem; update: Update | null };

const LAST_CHECK_KEY = "updateLastCheck";
const SKIP_KEY = "updateSkipVersion";

/**
 * 새 릴리스 확인·설치. 켤 때(잠깐 뒤)와 켜 둔 동안 12시간마다 조용히 확인하고, 새 버전이 있으면 창을 연다.
 * "업데이트 확인…" 메뉴(checkNow)는 결과를 늘 보여 주고, 건너뛴 버전도 다시 보여 준다.
 * 인코딩 중(busy)에는 설치하지 않는다 (다시 시작하면 진행 중인 작업이 끊긴다).
 */
export function useUpdater(busy: boolean) {
  const [state, setState] = useState<UpdateState>({ kind: "idle" });
  const [current, setCurrent] = useState<string | null>(null);
  const busyRef = useRef(busy);
  busyRef.current = busy;

  useEffect(() => {
    void getVersion().then(setCurrent).catch(() => undefined);
  }, []);

  const run = useCallback(async (manual: boolean) => {
    if (manual) setState({ kind: "checking" });
    try {
      localStorage.setItem(LAST_CHECK_KEY, String(Date.now()));
      const u = await check();
      if (!u) {
        if (manual) setState({ kind: "none" });
        return;
      }
      if (!manual && localStorage.getItem(SKIP_KEY) === u.version) return;
      // 자동 확인은 이미 열린 창(내려받는 중 등)을 덮지 않는다
      setState((s) => (manual || s.kind === "idle" ? { kind: "available", update: u } : s));
    } catch (e) {
      if (manual) setState({ kind: "error", message: String(e), problem: null, update: null });
      else console.warn("update check:", e);
    }
  }, []);

  // 자동 확인 (개발 실행·테스트에서는 하지 않는다)
  useEffect(() => {
    if (import.meta.env.DEV || import.meta.env.MODE === "test") return;
    const tick = () => {
      const last = localStorage.getItem(LAST_CHECK_KEY);
      if (dueForCheck(last === null ? null : Number(last), Date.now())) void run(false);
    };
    // 켤 때는 지난번 확인 시각과 관계없이 한 번 확인한다
    const first = setTimeout(() => void run(false), AUTO_CHECK_DELAY_MS);
    const every = setInterval(tick, 60 * 60 * 1000);
    return () => {
      clearTimeout(first);
      clearInterval(every);
    };
  }, [run]);

  const install = useCallback(async () => {
    const u = state.kind === "available" || state.kind === "error" ? state.update : null;
    if (!u || busyRef.current) return;
    let done = 0;
    let total: number | null = null;
    let shown = 0;
    setState({ kind: "downloading", update: u, done, total });
    try {
      await u.downloadAndInstall((ev) => {
        if (ev.event === "Started") total = ev.data.contentLength ?? null;
        else if (ev.event === "Progress") done += ev.data.chunkLength;
        // 조각마다 다시 그리지 않게 0.1초에 한 번
        const now = performance.now();
        if (ev.event !== "Progress" || now - shown > 100) {
          shown = now;
          setState({ kind: "downloading", update: u, done, total });
        }
      });
      setState({ kind: "restarting", update: u });
      localStorage.removeItem(SKIP_KEY);
      await relaunch();
    } catch (e) {
      const message = String(e);
      setState({ kind: "error", message, problem: installProblem(message), update: u });
    }
  }, [state]);

  const close = useCallback(() => {
    setState((s) => {
      if (s.kind === "downloading" || s.kind === "restarting") return s;
      if ("update" in s && s.update) void s.update.close().catch(() => undefined);
      return { kind: "idle" };
    });
  }, []);

  const skip = useCallback(() => {
    if (state.kind === "available") localStorage.setItem(SKIP_KEY, state.update.version);
    close();
  }, [state, close]);

  return { state, current, checkNow: () => void run(true), install: () => void install(), skip, close };
}
