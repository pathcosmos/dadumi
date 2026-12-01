import { useTranslation } from "react-i18next";
import { basename } from "../core/editor";
import { LanguagePicker } from "./LanguagePicker";

export function ProjectBar({
  name, path, dirty, autosaved, canUndo, canRedo, recent, agentTool,
  onRename, onNew, onOpen, onOpenPath, onSave, onUndo, onRedo,
}: {
  name: string;
  path: string | null;
  dirty: boolean;
  autosaved: boolean;
  canUndo: boolean;
  canRedo: boolean;
  recent: string[];
  /** MCP로 붙은 AI 에이전트가 방금 쓴 도구 (최근에 없으면 null) */
  agentTool: string | null;
  onRename: (n: string) => void;
  onNew: () => void;
  onOpen: () => void;
  onOpenPath: (p: string) => void;
  onSave: () => void;
  onUndo: () => void;
  onRedo: () => void;
}) {
  const { t } = useTranslation("queue");
  const state = path
    ? dirty ? t("projectBar.state.dirty") : t("projectBar.state.saved")
    : autosaved ? t("projectBar.state.autosaved") : "";
  return (
    <header className="projectbar">
      <input
        className="pname"
        aria-label={t("projectBar.name")}
        value={name}
        onChange={(e) => onRename(e.target.value)}
        placeholder={t("projectBar.name")}
      />
      <span className="small dim pstate" title={path ?? undefined}>{path ? basename(path) : t("projectBar.unsaved")} · {state}</span>
      {agentTool && (
        <span className="agent-badge small" role="status" title={t("projectBar.agentTip", { tool: agentTool })}>
          {t("projectBar.agent")}
        </span>
      )}
      <button onClick={onUndo} disabled={!canUndo} title={`${t("projectBar.undo")} (⌘Z)`} aria-label={t("projectBar.undo")}>↶<span className="lbl"> {t("projectBar.undo")}</span></button>
      <button onClick={onRedo} disabled={!canRedo} title={`${t("projectBar.redo")} (⇧⌘Z)`} aria-label={t("projectBar.redo")}>↷<span className="lbl"> {t("projectBar.redo")}</span></button>
      <span className="sep" />
      <button onClick={onNew} title={`${t("projectBar.new")} (⌘N)`}>{t("projectBar.new")}</button>
      <button onClick={onOpen} title={`${t("projectBar.openTitle")} (⌘O)`}>{t("projectBar.open")}</button>
      {recent.length > 0 && (
        <select aria-label={t("projectBar.recent")} value="" onChange={(e) => e.target.value && onOpenPath(e.target.value)}>
          <option value="">{t("projectBar.recentPlaceholder")}</option>
          {recent.map((p) => <option key={p} value={p}>{basename(p)}</option>)}
        </select>
      )}
      <button className={dirty || !path ? "accentbtn" : ""} onClick={onSave} title={`${t("projectBar.saveTitle")} (⌘S)`}>{t("projectBar.save")}</button>
      <LanguagePicker />
    </header>
  );
}
