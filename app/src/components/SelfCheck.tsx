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
  report, running, askEachTime, notification, modeProblem, onRerun, onApplyRecommend, onClose,
}: {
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
        </ul>
        {modeProblem && (
          <div className="checkfix">
            <span className="small warn">{modeProblem.split(" — ")[0]}</span>
            <button onClick={onApplyRecommend}>추천 설정 적용</button>
          </div>
        )}
        <div className="checkfoot">
          <span className="small dim mono" title={report?.ffmpegPath}>{report ? report.ffmpegPath.replace(/^.*\/Contents\//, "MiniCut.app/Contents/") : ""}</span>
          <button onClick={onRerun} disabled={running}>다시 점검</button>
          <button onClick={onClose}>닫기</button>
        </div>
      </div>
    </div>
  );
}
