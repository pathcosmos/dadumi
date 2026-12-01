import { useRef, useState, type InputHTMLAttributes } from "react";
import { parseNumberInput } from "../core/editor";

/**
 * 누르면 값 전체가 선택되는 입력칸 (눌러서 바로 쳐 넣으면 앞 값에 이어 붙지 않고 바뀐다).
 * 사람이 ⌘A를 누르지 않아도, 키 입력만 보낼 수 있는 에이전트도 같은 결과를 얻는다
 */
export function useSelectOnFocus() {
  const justFocused = useRef(false);
  return {
    onFocus: (e: React.FocusEvent<HTMLInputElement>) => {
      e.currentTarget.select();
      justFocused.current = true;
    },
    // 누르기를 뗄 때 WebKit이 선택을 풀고 커서를 놓지 않게 (포커스를 얻은 그 한 번만)
    onMouseUp: (e: React.MouseEvent<HTMLInputElement>) => {
      if (justFocused.current) e.preventDefault();
      justFocused.current = false;
    },
  };
}

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "min" | "max"> & {
  value: number;
  min: number;
  max: number;
  onCommit: (v: number) => void;
};

/**
 * 숫자 입력칸: 치는 동안에는 빈칸·중간 값도 그대로 두고(빈칸이 0으로 바뀌지 않음),
 * 범위 안의 숫자가 되면 바로 반영한다. Enter·다른 곳을 누르면 범위에 맞춰 확정하고, 읽을 수 없으면 원래 값으로.
 * Esc는 입력칸에 들어올 때의 값으로 되돌린다
 */
export function NumberField({ value, min, max, onCommit, onFocus, onBlur, onKeyDown, ...rest }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const sel = useSelectOnFocus();
  /** 들어올 때의 값 (Esc로 되돌릴 값) */
  const start = useRef(value);
  /** Esc로 나가는 중이면 blur에서 확정하지 않는다 */
  const cancelling = useRef(false);
  const commit = (text: string) => {
    const v = parseNumberInput(text, min, max);
    if (v !== null && v !== value) onCommit(v);
  };
  return (
    <input
      {...rest}
      type="number"
      min={min}
      max={max}
      value={draft ?? String(value)}
      onFocus={(e) => {
        start.current = value;
        sel.onFocus(e);
        onFocus?.(e);
      }}
      onMouseUp={sel.onMouseUp}
      onChange={(e) => {
        const text = e.target.value;
        setDraft(text);
        const v = parseNumberInput(text, -Infinity, Infinity);
        if (v !== null && v >= min && v <= max && v !== value) onCommit(v);
      }}
      onBlur={(e) => {
        if (cancelling.current) {
          if (start.current !== value) onCommit(start.current);
        } else if (draft !== null) commit(draft);
        cancelling.current = false;
        setDraft(null);
        onBlur?.(e);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        else if (e.key === "Escape") {
          cancelling.current = true;
          e.currentTarget.blur();
        }
        onKeyDown?.(e);
      }}
    />
  );
}
