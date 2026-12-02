import { useTranslation } from "react-i18next";

/** 지난 실행이 비정상 종료였을 때 (docs/stability-plan.md 2단계). Rust `crash_notice`가 돌려주는 값 */
export interface CrashInfo {
  signal: number | null;
  signalName: string | null;
  started: string | null;
  version: string | null;
}

/** 창 위쪽 안내: 진단 정보 내보내기 / 닫기. 업데이트 안내와 겹치지 않게 그 아래에 놓는다 */
export function CrashNotice({ info, onExport, onClose }: { info: CrashInfo; onExport: () => void; onClose: () => void }) {
  const { t } = useTranslation("app");
  const detail = [info.signalName, info.version && `v${info.version}`].filter(Boolean).join(" · ");
  return (
    <div className="update-notice crash-notice" role="alert">
      <div>
        <b>{t("diag.crashTitle")}</b>
        <div className="small dim">{t("diag.crashHint")}</div>
        {detail && <div className="small dim">{detail}</div>}
      </div>
      <button onClick={onExport}>{t("diag.export")}</button>
      <button className="x" onClick={onClose} aria-label={t("diag.close")} title={t("diag.close")}>×</button>
    </div>
  );
}
