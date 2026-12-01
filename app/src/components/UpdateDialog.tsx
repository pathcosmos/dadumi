import { useEffect } from "react";
import { Modal } from "./Modal";
import { useTranslation } from "react-i18next";
import { noteLines, pickNotes, progressText } from "../core/update";
import type { UpdateState } from "./useUpdater";

/** 업데이트 창: 확인 중 → (최신 | 새 버전 안내 → 내려받기 → 다시 시작) | 실패 */
export function UpdateDialog({
  state, current, busy, onInstall, onSkip, onOpenPage, onRetry, onClose,
}: {
  state: Exclude<UpdateState, { kind: "idle" }>;
  /** 지금 앱 버전 */
  current: string | null;
  /** 인코딩 중이면 설치하지 않는다 */
  busy: boolean;
  onInstall: () => void;
  onSkip: () => void;
  onOpenPage: () => void;
  onRetry: () => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation("app");
  const working = state.kind === "downloading" || state.kind === "restarting";
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && !working && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose, working]);

  const update = "update" in state ? state.update : null;
  const notes = update ? noteLines(pickNotes(update.rawJson, i18n.language, update.body)) : [];

  let head: string;
  if (state.kind === "checking") head = t("update.checking");
  else if (state.kind === "none") head = t("update.upToDate", { version: current ?? "" });
  else if (state.kind === "error") head = update ? t("update.failed") : t("update.checkFailed");
  else head = t("update.available", { version: update?.version ?? "" });

  return (
    <Modal className="check update" label={t("update.title")} onDismiss={() => !working && onClose()}>
        <div className="panel-head">
          <b>{t("update.title")}</b>
          <span className={`small ${state.kind === "error" ? "fail" : state.kind === "none" ? "ok" : "info"}`}>{head}</span>
          <button onClick={onClose} disabled={working} aria-label={t("update.close")}>×</button>
        </div>
        {update && (
          <div className="update-body">
            <div className="small dim">{t("update.versions", { current: current ?? "?", next: update.version })}</div>
            {notes.length > 0 && (
              <div className="update-notes">
                {notes.map((l, i) =>
                  l.kind === "item" ? <div key={i} className="item">• {l.text}</div> : l.kind === "head" ? <b key={i}>{l.text}</b> : <p key={i}>{l.text}</p>,
                )}
              </div>
            )}
          </div>
        )}
        {state.kind === "downloading" && (
          <div className="update-progress">
            <progress value={state.total ? state.done : undefined} max={state.total ?? undefined} />
            <span className="small dim">{t("update.downloading", { progress: progressText(state.done, state.total) })}</span>
          </div>
        )}
        {state.kind === "restarting" && <div className="update-progress small">{t("update.restarting")}</div>}
        {state.kind === "error" && (
          <div className="update-progress">
            {state.problem && <div className="small warn">{t(`update.problem.${state.problem}`)}</div>}
            <pre className="small dim">{state.message}</pre>
          </div>
        )}
        <div className="checkfoot">
          <span className="small dim">
            {state.kind === "available" && (busy ? <span className="warn">{t("update.busy")}</span> : t("update.restartNote"))}
          </span>
          {state.kind === "available" && (
            <>
              <button onClick={onSkip}>{t("update.skip")}</button>
              <button onClick={onClose}>{t("update.later")}</button>
              <button className="accentbtn" onClick={onInstall} disabled={busy}>{t("update.install")}</button>
            </>
          )}
          {state.kind === "error" && (
            <>
              <button onClick={onOpenPage}>{t("update.openPage")}</button>
              <button onClick={update ? onInstall : onRetry} disabled={busy && !!update}>{t("update.retry")}</button>
              <button onClick={onClose}>{t("update.close")}</button>
            </>
          )}
          {(state.kind === "none" || state.kind === "checking") && <button onClick={onClose}>{t("update.close")}</button>}
        </div>
    </Modal>
  );
}

/** 켤 때 새 버전을 찾으면 오른쪽 위에 띄우는 알림. 작업을 막지 않고, 설치는 업데이트 메뉴(또는 자세히 보기)로 */
export function UpdateNotice({ version, onOpen, onClose }: { version: string; onOpen: () => void; onClose: () => void }) {
  const { t } = useTranslation("app");
  return (
    <div className="update-notice" role="status">
      <div>
        <b>{t("update.notice", { version })}</b>
        <div className="small dim">{t("update.noticeHint")}</div>
      </div>
      <button onClick={onOpen}>{t("update.noticeOpen")}</button>
      <button className="x" onClick={onClose} aria-label={t("update.close")}>×</button>
    </div>
  );
}
