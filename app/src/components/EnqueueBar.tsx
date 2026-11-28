import { useEffect, useState } from "react";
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
  const [now, setNow] = useState(Date.now());
  const running = queue.find((j) => j.status === "running");
  const waiting = queue.filter((j) => j.status === "queued").length;
  useEffect(() => {
    if (!running && !waiting) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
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
          <button className="primary" onClick={onEnqueue} disabled={!canEnqueue} title="클립(파일 또는 컴파운드)마다 따로 작업을 만듭니다 (⌘E)">
            클립마다 큐에 추가 ({fileCount})
          </button>
        ) : (
          <button className="primary" onClick={onEnqueue} disabled={!canEnqueue} title="타임라인 전체를 영상 1편으로 (⌘E)">{askEachTime ? "큐에 추가…" : "큐에 추가"}</button>
        )}
      </div>
      {notice && <div className="small accent">{notice}</div>}
      <button className="qline small" onClick={onShowQueue} title="인코딩 큐 보기">
        {running || waiting
          ? `큐: ${running ? (running.phase === "analyzing" ? "분석 중" : `진행 ${Math.round(running.ratio * 100)}%`) : "대기"}${waiting ? ` · 대기 ${waiting}` : ""} · 남은 약 ${formatDuration(left)}${paused ? (running ? " · 이 작업 뒤 멈춤" : " · 시작 대기 — 인코딩 큐 탭에서 시작") : ""}`
          : `큐: ${queue.length ? `완료 ${done}${failed ? ` · 실패 ${failed}` : ""}` : "비어 있음"}`}
      </button>
    </div>
  );
}
