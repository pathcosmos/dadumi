import { useEffect } from "react";
import { checkRows, worstLevel, type CheckReport, type Level } from "../core/selfCheck";

const MARK: Record<Level, string> = { ok: "✓", info: "–", warn: "!", fail: "✕" };
const HEAD: Record<Level, string> = {
  ok: "모든 구성요소가 정상입니다",
  info: "사용할 수 있습니다 (일부 기능은 이 Mac에서 꺼짐)",
  warn: "사용할 수 있지만 확인할 것이 있습니다",
  fail: "이대로는 인코딩할 수 없습니다",
};

/** 환경 점검 결과 창. 첫 실행 때와 문제가 있을 때 자동으로, 그 밖에는 도움말 메뉴에서 연다. */
export function SelfCheck({
  report, running, askEachTime, notification, modeProblem, perf, onRerun, onApplyRecommend, onClose,
}: {
  /** 이 Mac의 인코딩 성능 (기기 프로필): 측정 중이면 step, 끝났으면 text와 권장 동시 수 */
  perf: { step: string | null; text: string | null; split: number | null };
  report: CheckReport | null;
  running: boolean;
  askEachTime: boolean;
  notification: boolean | null;
  /** 현재 인코딩 설정이 이 Mac에서 불가능한 이유 */
  modeProblem: string | null;
  onRerun: () => void;
  onApplyRecommend: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const rows = report ? checkRows(report, { askEachTime, notification }) : [];
  const worst = report ? worstLevel(rows) : null;

  return (
    <div className="modal-back" onMouseDown={onClose}>
      <div className="modal check" role="dialog" aria-label="환경 점검" onMouseDown={(e) => e.stopPropagation()}>
        <div className="panel-head">
          <b>환경 점검</b>
          <span className={`small ${worst ?? "dim"}`}>{running || !worst ? "점검 중…" : HEAD[worst]}</span>
          <button onClick={onClose} aria-label="닫기">×</button>
        </div>
        <ul className="checkrows">
          {rows.map((r) => (
            <li key={r.id} className={r.level}>
              <span className="mark" aria-label={r.level}>{MARK[r.level]}</span>
              <div>
                <div><b>{r.title}</b> <span className="small dim">{r.detail}</span></div>
                {r.hint && <div className="small hint">{r.hint}</div>}
              </div>
            </li>
          ))}
          {report && (perf.step || perf.text) && (
            <li className={perf.step ? "info" : "ok"}>
              <span className="mark">{perf.step ? "…" : MARK.ok}</span>
              <div>
                <div><b>인코딩 성능</b> <span className="small dim">{perf.step ? `측정 중 (20초쯤) — ${perf.step}` : perf.text}</span></div>
                {!perf.step && perf.split !== null && (
                  <div className="small hint">
                    {perf.split > 1
                      ? `이 Mac은 ${perf.split}개로 나눠 동시에 인코딩하는 쪽이 빠릅니다. 큐에 넣을 때 원본에 맞춰 자동으로 고릅니다.`
                      : "이 Mac은 나누지 않고 한 번에 인코딩하는 쪽이 빠릅니다."}
                  </div>
                )}
              </div>
            </li>
          )}
        </ul>
        {modeProblem && (
          <div className="checkfix">
            <span className="small warn">{modeProblem.split(" — ")[0]}</span>
            <button onClick={onApplyRecommend}>추천 설정 적용</button>
          </div>
        )}
        <div className="checkfoot">
          <span className="small dim mono" title={report?.ffmpegPath}>{report ? report.ffmpegPath.replace(/^.*\/Contents\//, "Dadumi.app/Contents/") : ""}</span>
          <button onClick={onRerun} disabled={running || !!perf.step}>다시 점검</button>
          <button onClick={onClose}>닫기</button>
        </div>
      </div>
    </div>
  );
}
