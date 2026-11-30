import { invoke } from "@tauri-apps/api/core";
import { useTranslation } from "react-i18next";
import { isPermissionError } from "../core/permissions";

/** 오류가 macOS 접근 거부(개인정보 보호)면 어디서 허용하는지 안내하고 시스템 설정을 연다. 다른 오류면 아무것도 그리지 않는다 */
export function PermissionHint({ message }: { message: string | null | undefined }) {
  const { t } = useTranslation("queue");
  if (!isPermissionError(message)) return null;
  return (
    <div className="small note perm-hint">
      {t("permission.hint")}{" "}
      <button onClick={() => void invoke("open_privacy_settings").catch(() => {})}>{t("permission.open")}</button>
    </div>
  );
}
