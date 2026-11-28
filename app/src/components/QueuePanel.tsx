import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { QueueRunner } from "../core/runner";
import { originLabel, type Queue } from "../core/queue";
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
  const waiting = queue.filter((j) => j.status === "queued").length;
  const running = queue.some((j) => j.status === "running");
  const reveal = (path: string) => void invoke("reveal_in_finder", { path }).catch((e) => alert(String(e)));

  return (
    <section className="queue">
      <div className="panel-head">
        <b>인코딩 큐</b>
        <span>
          {paused ? (
            <button className={`startq ${waiting ? "ready" : ""}`} onClick={onTogglePause} disabled={!waiting} title="대기 중인 작업을 차례로 인코딩합니다. 다 끝나면 다시 멈춥니다">
              ▶ 인코딩 시작
            </button>
          ) : (
            <button onClick={onTogglePause} title="진행 중인 작업은 끝까지 두고 다음 작업은 시작하지 않습니다">⏸ 멈춤</button>
          )}{" "}
          <button onClick={() => runner.clearFinished()}>끝난 작업 정리</button>
        </span>
      </div>
      {pending.length > 0 && (
        <div className="small dim qsum">
          남은 작업 {pending.length}개 · 전체 남은 시간 약 {formatDuration(totalLeft)}
          {paused ? " (시작 대기)" : ""} · 처리 속도 약 {learned.speed.toFixed(1)}배속
        </div>
      )}
      {paused && waiting > 0 && !running && (
        <div className="startbanner">
          대기 중인 작업 {waiting}개 — <b>▶ 인코딩 시작</b>을 눌러야 시작합니다
        </div>
      )}
      {paused && running && <div className="small warn" style={{ padding: "4px 10px" }}>지금 작업이 끝나면 멈춥니다 (다음 작업은 시작하지 않음)</div>}
      {queue.length === 0 && <span className="empty">비어 있음. "큐에 추가"로 작업을 쌓은 뒤 "인코딩 시작"을 누르면 차례로 인코딩합니다.</span>}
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
            {originLabel(j.origin) && <div className="small dim note">{originLabel(j.origin)}</div>}
            {(j.status === "queued" || j.status === "running") && (
              <div className="small dim note">
                영상 {formatDuration(projectDuration(j.project))} · 남은 약 {formatDuration(left)} · 예상 {size.upTo ? "최대 " : ""}{formatBytes(size.bytes)}
                {(j.project.output.parallel ?? 1) > 1 && " · 둘로 나눠 동시에"}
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
