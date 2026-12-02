import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ErrorHint } from "./ErrorHint";
import { PermissionHint } from "./PermissionHint";

/** 오류 배너: 한 줄 요약 + 자세히(원문) + 닫기 */
export function ErrorBanner({ message, onClose }: { message: string; onClose: () => void }) {
  const { t } = useTranslation("queue");
  const [more, setMore] = useState(false);
  const first = message.split("\n")[0];
  const long = message.length > 120 || message.includes("\n");
  return (
    <div className="error" role="alert">
      <span className="emsg">{long && !more ? first.slice(0, 120) + (first.length > 120 ? "…" : "") : null}{more || !long ? <pre>{message}</pre> : null}</span>
      <PermissionHint message={message} />
      <ErrorHint message={message} />
      {long && <button onClick={() => setMore((m) => !m)}>{more ? t("error.less") : t("error.more")}</button>}
      <button onClick={onClose} aria-label={t("error.close")} title={t("error.close")}>×</button>
    </div>
  );
}
