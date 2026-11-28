import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Queue } from "../core/queue";
import { formatDuration, learnedSpeed, remainingSec } from "../core/eta";
import * as EP from "../core/enqueueProgress";

/**
 * 오른쪽 열 아래 고정: 지금 탭의 주 동작.
 * - 출력 설정 탭: 검사 결과, 큐에 추가 버튼, 큐 요약
 * - 인코딩 큐 탭: 인코딩 시작/멈춤, 끝난 작업 정리 (작업마다의 취소·제거는 큐 목록에 있다)
 * 큐에 넣는 중의 진행과 알림은 두 탭 모두에서 보인다 (넣는 중에 큐 탭으로 옮겨도 들어오는 것을 볼 수 있게)
 */
export function EnqueueBar({
  tab, canEnqueue, askEachTime, fileCount, issues, notice, queue, paused, mode, progress, bench, colorBusy,
  onEnqueue, onCancel, onCloseProgress, onShowQueue, onTogglePause, onClearFinished,
}: {
  /** 지금 보이는 오른쪽 탭 */
  tab: "settings" | "queue";
  canEnqueue: boolean;
  askEachTime: boolean;
  fileCount: number;
  issues: { errors: string[]; warnings: string[] };
  notice: string | null;
  queue: Queue;
  paused: boolean;
  /** 결과 방식: 큐에 추가 버튼이 이 방식으로 작업을 만든다 */
  mode: "join" | "each";
  /** 큐에 넣는 중의 진행 (없으면 숨김) */
  progress: EP.EnqueueProgress | null;
  /** 돌고 있는 기기 성능 측정의 단계 (기다리는 중 표시용) */
  bench: { label: string; i: number; n: number } | null;
  /** 색 분석이 함께 돌고 있는지 (측정이 조금 느려질 수 있다) */
  colorBusy: boolean;
  onEnqueue: () => void;
  onCancel: () => void;
  onCloseProgress: () => void;
  onShowQueue: () => void;
  onTogglePause: () => void;
  onClearFinished: () => void;
}) {
  const { t } = useTranslation("queue");
  const [now, setNow] = useState(Date.now());
  const running = queue.find((j) => j.status === "running");
  const waiting = queue.filter((j) => j.status === "queued").length;
  useEffect(() => {
    if (!running && !waiting) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running, waiting]);
  const learned = learnedSpeed(queue);
  const left = queue.reduce((a, j) => a + remainingSec(j, learned, now), 0);
  const done = queue.filter((j) => j.status === "done").length;
  const failed = queue.filter((j) => j.status === "failed").length;
  const working = !!progress && (progress.status === "running" || progress.status === "cancelling");
  const cancelBtn = working && (
    <button onClick={onCancel} disabled={!EP.cancellable(progress!)} title={t("enqueue.progress.cancelTitle")}>
      {progress!.status === "cancelling" ? t("enqueue.progress.cancelling") : t("enqueue.progress.cancel")}
    </button>
  );
  const progressView = progress && progress.steps.length > 0 && <EnqueueProgressView p={progress} bench={bench} colorBusy={colorBusy} onClose={onCloseProgress} />;
  const noticeLine = notice && <div className={`small ${progress?.status === "done" ? "ok-text" : "accent"}`}>{notice}</div>;

  if (tab === "queue") {
    const finished = queue.length - queue.filter((j) => j.status === "queued" || j.status === "running").length;
    return (
      <div className="enqbar">
        {progressView}
        {noticeLine}
        <div className="enqbtns">
          {paused ? (
            <button className={`wide startq ${waiting ? "ready" : ""}`} onClick={onTogglePause} disabled={!waiting} title={t("panel.startTitle")}>
              ▶ {t("panel.start")}
            </button>
          ) : (
            <button className="wide" onClick={onTogglePause} title={t("panel.pauseTitle")}>⏸ {t("panel.pause")}</button>
          )}
          <button onClick={onClearFinished} disabled={!finished}>{t("panel.clearFinished")}</button>
          {cancelBtn}
        </div>
      </div>
    );
  }

  return (
    <div className="enqbar">
      {issues.errors.map((m) => <div key={m} className="small err-text">{m}</div>)}
      {issues.warnings.map((m) => <div key={m} className="small warn">{m}</div>)}
      <div className="enqbtns">
        {mode === "each" ? (
          <button className="primary" onClick={onEnqueue} disabled={!canEnqueue || working} title={t("enqueue.eachTitle")} aria-busy={working}>
            {working ? <><span className="spinner" aria-hidden />{t("enqueue.progress.busy")}</> : t("enqueue.each", { count: fileCount })}
          </button>
        ) : (
          <button className="primary" onClick={onEnqueue} disabled={!canEnqueue || working} title={t("enqueue.joinTitle")} aria-busy={working}>
            {working ? <><span className="spinner" aria-hidden />{t("enqueue.progress.busy")}</> : askEachTime ? t("enqueue.joinAsk") : t("enqueue.join")}
          </button>
        )}
        {cancelBtn}
      </div>
      {progressView}
      {noticeLine}
      <button className="qline small" onClick={onShowQueue} title={t("enqueue.showQueue")}>
        {t("enqueue.line.label", {
          parts: (running || waiting
            ? [
                running ? (running.phase === "analyzing" ? t("enqueue.line.analyzing") : t("enqueue.line.progress", { percent: Math.round(running.ratio * 100) })) : t("enqueue.line.waiting"),
                waiting ? t("enqueue.line.waitingCount", { count: waiting }) : "",
                t("enqueue.line.left", { duration: formatDuration(left) }),
                paused ? (running ? t("enqueue.line.pauseAfter") : t("enqueue.line.startWaiting")) : "",
              ]
            : queue.length
              ? [t("enqueue.line.done", { count: done }), failed ? t("enqueue.line.failed", { count: failed }) : ""]
              : [t("enqueue.line.empty")]
          ).filter(Boolean).join(" · "),
        })}
      </button>
    </div>
  );
}

/** 큐에 넣는 과정: 단계마다 끝남(✓)·진행 중(경과, 진행률, 남은 시간)·예정을 보여 준다 */
function EnqueueProgressView({ p, bench, colorBusy, onClose }: { p: EP.EnqueueProgress; bench: { label: string; i: number; n: number } | null; colorBusy: boolean; onClose: () => void }) {
  const { t } = useTranslation("queue");
  const live = p.status === "running" || p.status === "cancelling";
  const lastStarted = p.steps.reduce((m, s, k) => (s.startedAt !== undefined ? k : m), -1);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [live]);
  const at = live ? now : (p.endedAt ?? now);
  const secs = (s: number) => (s < 10 ? t("enqueue.progress.secs", { s: s.toFixed(1) }) : formatDuration(s));
  const total = secs(EP.elapsedSec(p.startedAt, at));
  const cur = EP.current(p);
  const measuring = !!cur && EP.KILLABLE.has(cur.id);
  const label = (s: EP.Step) => {
    if (s.id === "waitMeasure") return s.bench ? t("enqueue.progress.steps.waitBench") : t("enqueue.progress.steps.waitOther");
    if (s.id === "probeSplit") return t("enqueue.progress.steps.probeSplit", { n: s.n ?? 2 });
    return t(`enqueue.progress.steps.${s.id}`);
  };
  /** 진행 중인 단계의 오른쪽: 경과 · 진행률 · 남은 시간 (또는 보통 걸리는 시간) */
  const liveInfo = (s: EP.Step) => {
    const el = EP.elapsedSec(s.startedAt, at);
    const parts = [secs(el)];
    const f = s.id === "waitMeasure" && bench ? bench.i / bench.n : EP.fraction(s);
    if (f !== null) parts.push(`${Math.round(f * 100)}%`);
    const left = EP.remainingSec(s, at);
    const typical = EP.TYPICAL_SEC[s.id];
    if (left !== null) parts.push(t("enqueue.progress.left", { d: secs(Math.max(1, left)) }));
    else if (typical && el < typical * 1.5 && f === null) parts.push(t("enqueue.progress.usually", { d: formatDuration(typical) }));
    return parts.join(" · ");
  };
  const head =
    p.status === "done" ? t("enqueue.progress.doneTitle", { elapsed: total })
    : p.status === "cancelled" ? t("enqueue.progress.cancelledTitle")
    : p.status === "failed" ? t("enqueue.progress.failedTitle")
    : p.status === "cancelling" ? t("enqueue.progress.cancellingTitle", { elapsed: total })
    : t("enqueue.progress.title", { elapsed: total });
  return (
    <div className={`enqprog ${p.status}`} role="status" aria-live="polite">
      <div className="enqprog-head">
        <b>{head}</b>
        {!live && <button className="x" onClick={onClose} aria-label={t("enqueue.progress.close")}>×</button>}
      </div>
      <ol className="enqsteps">
        {p.steps.map((s, k) => {
          // 취소·실패로 끝났으면 마지막으로 거친 단계는 끝내지 못한 것: ✓ 대신 ✕
          const cut = (p.status === "cancelled" || p.status === "failed") && k === lastStarted;
          const state = s.startedAt === undefined ? "todo" : s.endedAt === undefined ? "now" : cut ? "cut" : "done";
          const f = state === "now" ? (s.id === "waitMeasure" && bench ? bench.i / bench.n : EP.fraction(s)) : null;
          return (
            <li key={`${s.id}-${s.n ?? 0}-${k}`} className={state}>
              <span className="mark" aria-hidden>{state === "done" ? "✓" : state === "cut" ? "✕" : state === "now" ? <span className="spinner" /> : "·"}</span>
              <span className="what">
                {label(s)}
                {state === "now" && s.id === "waitMeasure" && bench && <span className="dim"> — {t("enqueue.progress.benchStep", { step: bench.label, i: bench.i + 1, n: bench.n })}</span>}
              </span>
              <span className="mono dim when">{state === "now" ? liveInfo(s) : state === "done" || state === "cut" ? secs(EP.elapsedSec(s.startedAt, s.endedAt ?? at)) : ""}</span>
              {state === "now" && (f !== null ? <progress max={1} value={f} /> : <progress />)}
            </li>
          );
        })}
      </ol>
      {live && measuring && <div className="small dim">{t("enqueue.progress.probeHint")}</div>}
      {live && measuring && colorBusy && <div className="small dim">{t("enqueue.progress.colorHint")}</div>}
    </div>
  );
}
