import { useTranslation } from "react-i18next";
import { failureKind } from "../core/errorHint";

/** 흔한 실패(디스크 가득, 쓰기 권한 없음, 원본 없음 …)면 할 일을 한 줄로 알려 준다. 모르는 오류면 아무것도 그리지 않는다 */
export function ErrorHint({ message }: { message: string | null | undefined }) {
  const { t } = useTranslation("queue");
  const kind = failureKind(message);
  if (!kind) return null;
  return <div className="small note error-hint">{t(`hint.${kind}`)}</div>;
}
