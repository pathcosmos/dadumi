import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Trans, useTranslation } from "react-i18next";
import type { QueueRunner } from "../core/runner";
import { originLabel, type Queue } from "../core/queue";
import { estimatedBytes, formatBytes, formatDuration, learnedSpeed, projectDuration, remainingSec } from "../core/eta";

export function QueuePanel({ runner, queue, paused, onTogglePause }: { runner: QueueRunner; queue: Queue; paused: boolean; onTogglePause: () => void }) {
  const { t } = useTranslation("queue");
  // 남은 시간 표시를 1초마다 갱신
  const [now, setNow] = useState(Date.now());
  const active = queue.some((j) => j.status === "running" || j.status === "queued");
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);

  const learned = learnedSpeed(queue);
  const totalLeft = queue.reduce((a, j) => a + remainingSec(j, learned, now), 0);
  const pending = queue.filter((j) => j.status === "running" || j.status === "queued");
  const waiting = queue.filter((j) => j.status === "queued").length;
  const running = queue.some((j) => j.status === "running");
  const reveal = (path: string) => void invoke("reveal_in_finder", { path }).catch((e) => alert(String(e)));

  return (
    <section className="queue">
      <div className="panel-head">
        <b>{t("panel.title")}</b>
        <span>
          {paused ? (
            <button className={`startq ${waiting ? "ready" : ""}`} onClick={onTogglePause} disabled={!waiting} title={t("panel.startTitle")}>
              ▶ {t("panel.start")}
            </button>
          ) : (
            <button onClick={onTogglePause} title={t("panel.pauseTitle")}>⏸ {t("panel.pause")}</button>
          )}{" "}
          <button onClick={() => runner.clearFinished()}>{t("panel.clearFinished")}</button>
        </span>
      </div>
      {pending.length > 0 && (
        <div className="small dim qsum">
          {t("panel.summary", { count: pending.length, left: formatDuration(totalLeft) })}
          {paused ? t("panel.summaryWaiting") : ""} · {t("panel.speed", { speed: learned.speed.toFixed(1) })}
        </div>
      )}
      {paused && waiting > 0 && !running && (
        <div className="startbanner">
          <Trans t={t} i18nKey="panel.startBanner" count={waiting} values={{ start: `▶ ${t("panel.start")}` }} components={{ b: <b /> }} />
        </div>
      )}
      {paused && running && <div className="small warn" style={{ padding: "4px 10px" }}>{t("panel.pausingAfterCurrent")}</div>}
      {queue.length === 0 && <span className="empty">{t("panel.empty")}</span>}
      {queue.map((j) => {
        const size = estimatedBytes(j.project);
        const left = remainingSec(j, learned, now);
        const took = j.finishedAt && j.startedAt ? (j.finishedAt - j.startedAt) / 1000 : null;
        return (
          <div key={j.id} className="job">
            <span title={j.project.output.path}>{j.name}</span>
            <span className="dim">
              {j.status === "running" && j.phase === "analyzing" ? t("status.analyzing") : t(`status.${j.status}`)}
              {j.status === "running" && j.phase !== "analyzing" && ` ${Math.round(j.ratio * 100)}%`}
            </span>
            {j.status === "running" && j.phase !== "analyzing" && <progress value={j.ratio} max={1} />}
            {originLabel(j.origin) && <div className="small dim note">{originLabel(j.origin)}</div>}
            {(j.status === "queued" || j.status === "running") && (
              <div className="small dim note">
                {t("job.video", { duration: formatDuration(projectDuration(j.project)) })} · {t("job.left", { duration: formatDuration(left) })} ·{" "}
                {t(size.upTo ? "job.sizeUpTo" : "job.size", { size: formatBytes(size.bytes) })}
                {(j.project.output.parallel ?? 1) > 1 && ` · ${t("job.parallel")}`}
              </div>
            )}
            {j.status === "done" && took !== null && <div className="small dim note">{t("job.took", { duration: formatDuration(took) })}</div>}
            {j.note && <div className="small dim note">{j.note}</div>}
            {j.error && <pre className="err">{j.error}</pre>}
            {(j.status === "queued" || j.status === "running") && <button onClick={() => runner.cancel(j.id)}>{t("job.cancel")}</button>}
            {(j.status === "failed" || j.status === "cancelled") && <button onClick={() => runner.retry(j.id)}>{t("job.retry")}</button>}
            {j.status === "done" && <button onClick={() => reveal(j.project.output.path)}>{t("job.reveal")}</button>}
            {j.status !== "running" && <button onClick={() => runner.remove(j.id)}>{t("job.remove")}</button>}
          </div>
        );
      })}
    </section>
  );
}
