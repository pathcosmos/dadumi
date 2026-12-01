import { formatTime, type Clips, type EditorClip, type OutputMode } from "../core/editor";
import { COLOR_STYLES, type ClipColorStyle } from "../core/color";
import { unitName, units } from "../core/compound";
import { useTranslation } from "react-i18next";

const used = (c: EditorClip) => (c.segments.length ? c.segments.reduce((a, s) => a + s.end - s.start, 0) : c.duration);
const pieces = (c: EditorClip) => Math.max(1, c.segments.length);

/**
 * 타임라인의 클립 목록: 파일 하나 또는 컴파운드 하나가 한 줄. 순서, 빼기, 원래대로, 원본 없음 → 다시 연결.
 * 컴파운드는 인코딩을 위해 하나로 확정한 클립이라 풀지 않는다.
 * 편집은 타임라인에서 한다.
 * 클립이 둘 이상이면 결과 방식(하나로 합치기 / 클립마다 따로)을 고른다. 클립별 색 스타일은 클립마다 따로일 때만 고를 수 있고,
 * 합치기에서는 "보정 없음"만 클립별로 남긴다 (예전에 따로 정한 스타일은 보여 주고 지울 수 있게).
 */
export function ClipList({
  clips, onFocus, onAdd, onRemove, onMove, onReset, onClearAll, busy, missing, onRelink, colorInfo, colorMode, onClipStyle,
  outputMode, perClip, onOutputMode,
}: {
  clips: Clips;
  onFocus: (id: string) => void;
  onAdd: () => void;
  /** 단위 키(파일 id 또는 컴파운드 id) */
  onRemove: (key: string) => void;
  onMove: (key: string, d: -1 | 1) => void;
  onReset: (id: string) => void;
  onClearAll: () => void;
  busy: boolean;
  missing: Set<string>;
  onRelink: (id: string) => void;
  colorInfo: (c: EditorClip) => string | null;
  colorMode: "none" | "auto" | "lut";
  /** 색 스타일 지정 (undefined = 프로젝트 설정 따름). 컴파운드 구성원 id를 주면 컴파운드 전체에 */
  onClipStyle: (id: string, style: ClipColorStyle | undefined) => void;
  /** 고른 결과 방식 */
  outputMode: OutputMode;
  /** 클립별 색 스타일을 고를 수 있는지 (실제로 클립마다 따로일 때) */
  perClip: boolean;
  onOutputMode: (m: OutputMode) => void;
}) {
  const { t } = useTranslation("editor");
  const us = units(clips);
  const shared = (path: string) => clips.filter((c) => c.path === path).length > 1;
  return (
    <aside className="clips">
      <div className="panel-head">
        <b>{t("clipList.title")}</b>
        <span>
          {clips.length > 0 && <button onClick={onClearAll} title={t("clipList.clearAllTip")}>{t("clipList.clearAll")}</button>}{" "}
          <button onClick={onAdd} disabled={busy}>{busy ? t("clipList.reading") : t("clipList.addFiles")}</button>
        </span>
      </div>
      {us.length > 1 && (
        <div className="outmode">
          <div className="outmode-btns" role="radiogroup" aria-label={t("clipList.outputMode.label")}>
            <button role="radio" aria-checked={outputMode === "join"} className={outputMode === "join" ? "on" : ""} onClick={() => onOutputMode("join")}>
              {t("clipList.outputMode.join")}
            </button>
            <button role="radio" aria-checked={outputMode === "each"} className={outputMode === "each" ? "on" : ""} onClick={() => onOutputMode("each")}>
              {t("clipList.outputMode.eachCount", { count: us.length })}
            </button>
          </div>
          <div className="small dim">
            {outputMode === "join"
              ? t("clipList.outputMode.joinHelp")
              : t("clipList.outputMode.eachHelp", { count: us.length })}
          </div>
        </div>
      )}
      {clips.length === 0 && <p className="empty">{t("clipList.empty")}</p>}
      {us.map((u, ui) => {
        const members = clips.slice(u.first, u.last + 1);
        const head = members[0];
        const isComp = !!u.compound;
        const total = members.reduce((a, c) => a + used(c), 0);
        const lost = members.filter((c) => missing.has(c.path));
        const info = colorInfo(head);
        const name = unitName(clips, u);
        const summary = isComp
          ? t("clipList.compoundSummary", { files: t("clipList.files", { count: new Set(members.map((c) => c.path)).size }), pieces: t("clipList.pieces", { count: members.reduce((a, c) => a + pieces(c), 0) }) })
          : head.segments.length
            ? (shared(head.path) ? t("clipList.piecesUsedPart", { pieces: t("clipList.pieces", { count: head.segments.length }), used: formatTime(total) }) : t("clipList.piecesUsed", { pieces: t("clipList.pieces", { count: head.segments.length }), used: formatTime(total) }))
            : t("clipList.wholeFile");
        // 접근성: 줄 하나를 이름 붙은 묶음 하나로 (이름·길이·사용 구간·색 정보를 따로 읽히는 글 4개 대신).
        // 클립이 많아도 접근성 트리가 덜 커지고, 버튼 이름에 클립 이름이 들어가 어느 줄의 버튼인지 알 수 있다
        const rowLabel = [name, formatTime(isComp ? total : head.duration), summary, info].filter(Boolean).join(" · ");
        return (
          <div
            key={u.key}
            className={`clip ${isComp ? "compound-clip" : ""} ${lost.length ? "missing-clip" : ""}`}
            onClick={() => onFocus(head.id)}
            title={t("clipList.focusTip")}
            role="group"
            aria-label={rowLabel}
          >
            <div className="clip-title" aria-hidden>
              <span className="swatch" style={{ background: color(ui) }} />
              {isComp && <span className="cbadge" aria-hidden>▣</span>}
              <span className="name" title={isComp ? members.map((c) => c.name).join("\n") : head.path}>{name}</span>
              <span className="mono dim">{formatTime(isComp ? total : head.duration)}</span>
            </div>
            <div className="dim small" aria-hidden>{summary}</div>
            {isComp && (
              // 구성 파일은 접어서 이름만 (파일별 설정은 없음: 색·순서·빼기는 컴파운드 단위)
              <details className="members small dim" onClick={(e) => e.stopPropagation()}>
                <summary>{t("clipList.showMembers")}</summary>
                <ul>
                  {members.map((c) => (
                    <li key={c.id}>
                      <span className="name" title={c.path}>{c.name}</span>
                      <span className="mono">{formatTime(used(c))}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {info && <div className="dim small colorinfo" aria-hidden>{info}</div>}
            {colorMode !== "none" && (
              <div className="clip-style" onClick={(e) => e.stopPropagation()}>
                <select
                  aria-label={t("clipList.styleAria", { name })}
                  value={head.colorStyle ?? ""}
                  onChange={(e) => onClipStyle(head.id, (e.target.value || undefined) as ClipColorStyle | undefined)}
                  title={
                    !perClip
                      ? t("clipList.styleTipJoin")
                      : isComp ? t("clipList.styleTipCompound") : t("clipList.styleTipFile")
                  }
                >
                  <option value="">{t("clipList.styleProject")}</option>
                  {colorMode === "auto" &&
                    COLOR_STYLES.filter((x) => perClip || x.id === head.colorStyle).map((x) => (
                      <option key={x.id} value={x.id}>
                        {t(perClip ? (isComp ? "clipList.styleCompound" : "clipList.styleFile") : (isComp ? "clipList.styleCompoundLegacy" : "clipList.styleFileLegacy"), { style: x.label })}
                      </option>
                    ))}
                  <option value="none">{t(isComp ? "clipList.styleNoneCompound" : "clipList.styleNoneFile")}</option>
                </select>
              </div>
            )}
            {lost.map((c) => (
              <div key={c.id} className="missing" onClick={(e) => e.stopPropagation()}>
                {isComp ? t("clipList.missingNamed", { name: c.name }) : t("clipList.missing")} <button onClick={() => onRelink(c.id)}>{t("clipList.relink")}</button>
              </div>
            ))}
            <div className="clip-actions" onClick={(e) => e.stopPropagation()}>
              <button onClick={() => onMove(u.key, -1)} disabled={ui === 0} aria-label={`${name} ${t("clipList.up")}`} title={t("clipList.upTip")}>↑</button>
              <button onClick={() => onMove(u.key, 1)} disabled={ui === us.length - 1} aria-label={`${name} ${t("clipList.down")}`} title={t("clipList.downTip")}>↓</button>
              <button onClick={() => onRemove(u.key)} aria-label={`${name} ${t("clipList.remove")}`} title={isComp ? t("clipList.removeCompoundTip") : t("clipList.removeFileTip")}>{t("clipList.remove")}</button>
              {!isComp && head.segments.length > 0 && !shared(head.path) && (
                <button onClick={() => onReset(head.id)} aria-label={`${name} ${t("clipList.reset")}`} title={t("clipList.resetTip")}>{t("clipList.reset")}</button>
              )}
            </div>
          </div>
        );
      })}
    </aside>
  );
}

const PALETTE = ["#4f8cff", "#34c38f", "#f1b44c", "#e8618c", "#9b7dff", "#3fc1d6"];
export const color = (i: number) => PALETTE[i % PALETTE.length];
