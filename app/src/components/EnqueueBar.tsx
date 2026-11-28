import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Queue } from "../core/queue";
import { formatDuration, learnedSpeed, remainingSec } from "../core/eta";

/** 오른쪽 열 아래 고정: 검사 결과, 큐에 추가 버튼, 큐 요약 (어느 탭에서든 보인다) */
export function EnqueueBar({
  canEnqueue, askEachTime, fileCount, issues, notice, queue, paused, mode, onEnqueue, onShowQueue,
}: {
  canEnqueue: boolean;
  askEachTime: boolean;
  fileCount: number;
  issues: { errors: string[]; warnings: string[] };
  notice: string | null;
  queue: Queue;
  paused: boolean;
  /** 결과 방식: 큐에 추가 버튼이 이 방식으로 작업을 만든다 */
  mode: "join" | "each";
  onEnqueue: () => void;
  onShowQueue: () => void;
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

  return (
    <div className="enqbar">
      {issues.errors.map((m) => <div key={m} className="small err-text">{m}</div>)}
      {issues.warnings.map((m) => <div key={m} className="small warn">{m}</div>)}
      <div className="enqbtns">
        {mode === "each" ? (
          <button className="primary" onClick={onEnqueue} disabled={!canEnqueue} title={t("enqueue.eachTitle")}>
            {t("enqueue.each", { count: fileCount })}
          </button>
        ) : (
          <button className="primary" onClick={onEnqueue} disabled={!canEnqueue} title={t("enqueue.joinTitle")}>{askEachTime ? t("enqueue.joinAsk") : t("enqueue.join")}</button>
        )}
      </div>
      {notice && <div className="small accent">{notice}</div>}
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
