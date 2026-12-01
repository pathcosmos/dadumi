import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** 지금 떠 있는 대화 상자 수 (겹쳐 뜰 때 마지막 것이 닫혀야 뒤 화면을 되살린다) */
let openCount = 0;

/**
 * 창 위에 뜨는 대화 상자. 문서 맨 끝(body)에 그리고, 떠 있는 동안 뒤 화면(#root)을 inert로 만든다:
 * 뒤 화면은 눌리지도 초점을 받지도 않고 접근성 트리에서도 빠진다. 그래서 VoiceOver와 화면을 읽는 AI 에이전트에게는
 * 대화 상자만 보인다 (예전에는 화면 요소 뒤에 붙어, 요소가 많으면 읽는 한도에 걸려 대화 상자 버튼을 못 찾았다).
 * 뜨면 대화 상자로 초점을 옮기고, Esc나 바깥 누르기는 onDismiss
 */
export function Modal({ className, label, onDismiss, children }: {
  className?: string;
  label: string;
  onDismiss: () => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;
  useEffect(() => {
    const root = document.getElementById("root");
    openCount++;
    if (root) root.inert = true;
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    return () => {
      openCount--;
      if (root && openCount === 0) root.inert = false;
      // 닫히면 열기 전에 초점이 있던 곳으로
      if (openCount === 0 && before && document.contains(before)) before.focus();
    };
  }, []);
  return createPortal(
    <div className="modal-back" onMouseDown={() => dismiss.current()}>
      <div
        ref={box}
        className={`modal ${className ?? ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          e.stopPropagation();
          dismiss.current();
        }}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
