import { basename } from "../core/editor";

export function ProjectBar({
  name, path, dirty, autosaved, canUndo, canRedo, recent,
  onRename, onNew, onOpen, onOpenPath, onSave, onUndo, onRedo,
}: {
  name: string;
  path: string | null;
  dirty: boolean;
  autosaved: boolean;
  canUndo: boolean;
  canRedo: boolean;
  recent: string[];
  onRename: (n: string) => void;
  onNew: () => void;
  onOpen: () => void;
  onOpenPath: (p: string) => void;
  onSave: () => void;
  onUndo: () => void;
  onRedo: () => void;
}) {
  const state = path
    ? dirty ? "파일과 다름 (변경 내용은 자동 보관됨)" : "파일에 저장됨"
    : autosaved ? "자동 보관됨 · 아직 파일로 저장 안 함" : "";
  return (
    <header className="projectbar">
      <input
        className="pname"
        aria-label="프로젝트 이름"
        value={name}
        onChange={(e) => onRename(e.target.value)}
        placeholder="프로젝트 이름"
      />
      <span className="small dim pstate" title={path ?? undefined}>{path ? basename(path) : "저장되지 않은 프로젝트"} · {state}</span>
      <button onClick={onUndo} disabled={!canUndo} title="실행 취소 (⌘Z)" aria-label="실행 취소">↶<span className="lbl"> 실행 취소</span></button>
      <button onClick={onRedo} disabled={!canRedo} title="다시 실행 (⇧⌘Z)" aria-label="다시 실행">↷<span className="lbl"> 다시 실행</span></button>
      <span className="sep" />
      <button onClick={onNew} title="새 프로젝트 (⌘N)">새 프로젝트</button>
      <button onClick={onOpen} title="프로젝트 열기 (⌘O)">열기…</button>
      {recent.length > 0 && (
        <select aria-label="최근 프로젝트" value="" onChange={(e) => e.target.value && onOpenPath(e.target.value)}>
          <option value="">최근…</option>
          {recent.map((p) => <option key={p} value={p}>{basename(p)}</option>)}
        </select>
      )}
      <button className={dirty || !path ? "accentbtn" : ""} onClick={onSave} title="프로젝트 저장 (⌘S)">저장</button>
    </header>
  );
}
