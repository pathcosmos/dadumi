/** 실행 취소/다시 실행용 상태 이력 (불변 객체 스냅샷) */
export interface History<T> {
  past: T[];
  present: T;
  future: T[];
}

export const initHistory = <T>(present: T): History<T> => ({ past: [], present, future: [] });

/** 새 상태를 기록한다. 같은 객체면 무시, 다시 실행 목록은 버린다. */
export function push<T>(h: History<T>, next: T, limit = 100): History<T> {
  if (next === h.present) return h;
  return { past: [...h.past, h.present].slice(-limit), present: next, future: [] };
}

export function undo<T>(h: History<T>): History<T> {
  if (!h.past.length) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] };
}

export function redo<T>(h: History<T>): History<T> {
  if (!h.future.length) return h;
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) };
}

export const canUndo = <T>(h: History<T>) => h.past.length > 0;
export const canRedo = <T>(h: History<T>) => h.future.length > 0;
