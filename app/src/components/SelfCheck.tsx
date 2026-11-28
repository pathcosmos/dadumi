import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { checkRows, worstLevel, type CheckReport, type Level } from "../core/selfCheck";

const MARK: Record<Level, string> = { ok: "✓", info: "–", warn: "!", fail: "✕" };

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
  const { t } = useTranslation("queue");
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const rows = report ? checkRows(report, { askEachTime, notification }) : [];
  const worst = report ? worstLevel(rows) : null;

  return (
    <div className="modal-back" onMouseDown={onClose}>
      <div className="modal check" role="dialog" aria-label={t("selfCheck.title")} onMouseDown={(e) => e.stopPropagation()}>
        <div className="panel-head">
          <b>{t("selfCheck.title")}</b>
          <span className={`small ${worst ?? "dim"}`}>{running || !worst ? t("selfCheck.running") : t(`selfCheck.head.${worst}`)}</span>
          <button onClick={onClose} aria-label={t("selfCheck.close")}>×</button>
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
                <div><b>{t("selfCheck.perf.title")}</b> <span className="small dim">{perf.step ? t("selfCheck.perf.measuring", { step: perf.step }) : perf.text}</span></div>
                {!perf.step && perf.split !== null && (
                  <div className="small hint">
                    {perf.split > 1 ? t("selfCheck.perf.splitFaster", { count: perf.split }) : t("selfCheck.perf.wholeFaster")}
                  </div>
                )}
              </div>
            </li>
          )}
        </ul>
        {modeProblem && (
          <div className="checkfix">
            <span className="small warn">{modeProblem.split(" — ")[0]}</span>
            <button onClick={onApplyRecommend}>{t("selfCheck.applyRecommend")}</button>
          </div>
        )}
        <div className="checkfoot">
          <span className="small dim mono" title={report?.ffmpegPath}>{report ? report.ffmpegPath.replace(/^.*\/Contents\//, "Dadumi.app/Contents/") : ""}</span>
          <button onClick={onRerun} disabled={running || !!perf.step}>{t("selfCheck.rerun")}</button>
          <button onClick={onClose}>{t("selfCheck.close")}</button>
        </div>
      </div>
    </div>
  );
}
