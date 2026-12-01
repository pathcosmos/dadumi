import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getVersion } from "@tauri-apps/api/app";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { LAUNCH_CHECK_DELAY_MS, installProblem, type InstallProblem } from "../core/update";

export type UpdateState =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "none" }
  | { kind: "available"; update: Update }
  | { kind: "downloading"; update: Update; done: number; total: number | null }
  | { kind: "restarting"; update: Update }
  | { kind: "error"; message: string; problem: InstallProblem; update: Update | null };

const SKIP_KEY = "updateSkipVersion";

/** 업데이트 메뉴에 새 버전 설치 항목을 보이거나 감춘다 */
function markMenu(version: string | null) {
  void invoke("set_update_available", { version }).catch(() => undefined);
}

/**
 * 새 릴리스 확인·설치. 업데이트는 "업데이트" 메뉴(checkNow)로만 받는다.
 * 켤 때 한 번 조용히 확인해서 새 버전이 있으면 알림(notice)을 띄우고 메뉴에 설치 항목을 더한다.
 * 켜 둔 동안 다시 확인하지 않고, 저절로 내려받거나 설치하지도 않는다.
 * 인코딩 중(busy)에는 설치하지 않는다 (다시 시작하면 진행 중인 작업이 끊긴다).
 */
export function useUpdater(busy: boolean) {
  const [state, setState] = useState<UpdateState>({ kind: "idle" });
  const [current, setCurrent] = useState<string | null>(null);
  /** 켤 때 찾은 새 버전 (알림에 쓴다). 닫거나 건너뛰면 null */
  const [notice, setNotice] = useState<string | null>(null);
  const busyRef = useRef(busy);
  busyRef.current = busy;

  useEffect(() => {
    void getVersion().then(setCurrent).catch(() => undefined);
    // 예전 버전이 남긴 주기적 확인 기록
    localStorage.removeItem("updateLastCheck");
  }, []);

  /** 메뉴에서 확인: 결과를 창으로 보여 준다 (건너뛴 버전도) */
  const checkNow = useCallback(async () => {
    setNotice(null);
    setState({ kind: "checking" });
    try {
      const u = await check();
      markMenu(u?.version ?? null);
      setState(u ? { kind: "available", update: u } : { kind: "none" });
    } catch (e) {
      setState({ kind: "error", message: String(e), problem: null, update: null });
    }
  }, []);

  // 켤 때 한 번 (개발 실행·테스트에서는 하지 않는다)
  useEffect(() => {
    if (import.meta.env.DEV || import.meta.env.MODE === "test") return;
    const first = setTimeout(async () => {
      try {
        const u = await check();
        if (!u) return;
        markMenu(u.version);
        if (localStorage.getItem(SKIP_KEY) !== u.version) setNotice(u.version);
        // 설치는 메뉴에서 다시 확인해서 한다. 이 확인 결과는 버린다
        void u.close().catch(() => undefined);
      } catch (e) {
        console.warn("update check:", e);
      }
    }, LAUNCH_CHECK_DELAY_MS);
    return () => clearTimeout(first);
  }, []);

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

  /** 이 버전은 켤 때 알리지 않는다 (메뉴의 설치 항목은 남는다) */
  const skip = useCallback(() => {
    if (state.kind === "available") localStorage.setItem(SKIP_KEY, state.update.version);
    close();
  }, [state, close]);

  return {
    state,
    current,
    notice,
    dismissNotice: () => setNotice(null),
    checkNow: () => void checkNow(),
    install: () => void install(),
    skip,
    close,
  };
}
