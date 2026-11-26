import { useState } from "react";

/** 오류 배너: 한 줄 요약 + 자세히(원문) + 닫기 */
export function ErrorBanner({ message, onClose }: { message: string; onClose: () => void }) {
  const [more, setMore] = useState(false);
  const first = message.split("\n")[0];
  const long = message.length > 120 || message.includes("\n");
  return (
    <div className="error" role="alert">
      <span className="emsg">{long && !more ? first.slice(0, 120) + (first.length > 120 ? "…" : "") : null}{more || !long ? <pre>{message}</pre> : null}</span>
      {long && <button onClick={() => setMore((m) => !m)}>{more ? "접기" : "자세히"}</button>}
      <button onClick={onClose} aria-label="닫기" title="닫기">×</button>
    </div>
  );
}
