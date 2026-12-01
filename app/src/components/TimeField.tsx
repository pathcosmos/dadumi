import { useRef, useState, type InputHTMLAttributes } from "react";
import { formatTime, parseTime } from "../core/editor";
import { useSelectOnFocus } from "./NumberField";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  /** 지금 시각(초) — 입력하는 동안에는 바뀌어도 칸의 글은 그대로 */
  value: number;
  onSeek: (sec: number) => void;
};

/**
 * 재생 위치를 보여 주고 받는 칸: 누르면 전체가 선택되고, "1:23.5"나 "83.5"를 치고 Enter면 그 시각으로 간다.
 * Enter로 옮긴 뒤에는 칸에서 나가므로 B(자르기) 같은 단축키를 바로 쓸 수 있다. 읽을 수 없는 글이면 칸에 남아 빨갛게, Esc는 취소
 */
export function TimeField({ value, onSeek, onKeyDown, ...rest }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const sel = useSelectOnFocus();
  /** 들어올 때 보이던 글 — 고치지 않고 나가면 움직이지 않는다 (반올림한 값으로 옮겨지지 않게) */
  const startText = useRef("");
  const cancelling = useRef(false);
  const bad = draft !== null && parseTime(draft) === null;
  return (
    <input
      {...rest}
      type="text"
      inputMode="decimal"
      spellCheck={false}
      autoComplete="off"
      aria-invalid={bad || undefined}
      className={`${rest.className ?? ""} ${bad ? "bad" : ""}`}
      value={draft ?? formatTime(value)}
      onFocus={(e) => {
        startText.current = formatTime(value);
        setDraft(startText.current);
        sel.onFocus(e);
      }}
      onMouseUp={sel.onMouseUp}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        const v = draft === null ? null : parseTime(draft);
        if (!cancelling.current && v !== null && draft !== startText.current) onSeek(v);
        cancelling.current = false;
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          if (!bad) e.currentTarget.blur();
        } else if (e.key === "Escape") {
          cancelling.current = true;
          e.currentTarget.blur();
        }
        onKeyDown?.(e);
      }}
    />
  );
}
