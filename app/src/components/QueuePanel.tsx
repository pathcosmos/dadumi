import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { QueueRunner } from "../core/runner";
import type { Queue } from "../core/queue";
import { estimatedBytes, formatBytes, formatDuration, learnedSpeed, projectDuration, remainingSec } from "../core/eta";

const STATUS: Record<string, string> = { queued: "대기", running: "진행 중", done: "완료", failed: "실패", cancelled: "취소됨" };

export function QueuePanel({ runner, queue, paused, onTogglePause }: { runner: QueueRunner; queue: Queue; paused: boolean; onTogglePause: () => void }) {
  // 남은 시간 표시를 1초마다 갱신
  const [now, setNow] = useState(Date.now());
  const active = queue.some((j) => j.status === "running" || j.status === "queued");
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);

  const learned = learnedSpeed(queue);
  const totalLeft = queue.reduce((a, j) => a + remainingSec(j, learned, now), 0);
  const pending = queue.filter((j) => j.status === "running" || j.status === "queued");
  const reveal = (path: string) => void invoke("reveal_in_finder", { path }).catch((e) => alert(String(e)));

  return (
    <section className="queue">
      <div className="panel-head">
        <b>인코딩 큐</b>
        <span>
          <button onClick={onTogglePause} title="진행 중인 작업은 끝까지 두고 다음 작업만 멈춥니다">{paused ? "▶ 재개" : "⏸ 일시정지"}</button>{" "}
          <button onClick={() => runner.clearFinished()}>끝난 작업 정리</button>
        </span>
      </div>
      {pending.length > 0 && (
        <div className="small dim qsum">
          남은 작업 {pending.length}개 · 전체 남은 시간 약 {formatDuration(totalLeft)}
          {paused ? " (일시정지 중)" : ""} · 처리 속도 약 {learned.speed.toFixed(1)}배속
        </div>
      )}
      {paused && <div className="small warn" style={{ padding: "4px 10px" }}>일시정지됨 — 대기 중인 작업은 재개하기 전까지 시작되지 않습니다</div>}
      {queue.length === 0 && <span className="empty">비어 있음. "큐에 추가"를 누르면 출력 폴더에 바로 쌓입니다.</span>}
      {queue.map((j) => {
        const size = estimatedBytes(j.project);
        const left = remainingSec(j, learned, now);
        const took = j.finishedAt && j.startedAt ? (j.finishedAt - j.startedAt) / 1000 : null;
        return (
          <div key={j.id} className="job">
            <span title={j.project.output.path}>{j.name}</span>
            <span className="dim">
              {j.status === "running" && j.phase === "analyzing" ? "화질 분석 중" : STATUS[j.status]}
              {j.status === "running" && j.phase !== "analyzing" && ` ${Math.round(j.ratio * 100)}%`}
            </span>
            {j.status === "running" && j.phase !== "analyzing" && <progress value={j.ratio} max={1} />}
            {(j.status === "queued" || j.status === "running") && (
              <div className="small dim note">
                영상 {formatDuration(projectDuration(j.project))} · 남은 약 {formatDuration(left)} · 예상 {size.upTo ? "최대 " : ""}{formatBytes(size.bytes)}
              </div>
            )}
            {j.status === "done" && took !== null && <div className="small dim note">걸린 시간 {formatDuration(took)}</div>}
            {j.note && <div className="small dim note">{j.note}</div>}
            {j.error && <pre className="err">{j.error}</pre>}
            {(j.status === "queued" || j.status === "running") && <button onClick={() => runner.cancel(j.id)}>취소</button>}
            {(j.status === "failed" || j.status === "cancelled") && <button onClick={() => runner.retry(j.id)}>재시도</button>}
            {j.status === "done" && <button onClick={() => reveal(j.project.output.path)}>Finder에서 보기</button>}
            {j.status !== "running" && <button onClick={() => runner.remove(j.id)}>삭제</button>}
          </div>
        );
      })}
    </section>
  );
}
