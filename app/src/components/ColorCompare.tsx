import { useEffect, useState } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { COLOR_STYLES, colorParams, describe, resolveStyle, styleFilter, type ColorStats, type ColorStyle } from "../core/color";

export type CompareTarget = "clip" | "selection" | "project";
import { formatTime } from "../core/editor";
import { useTranslation } from "react-i18next";

type Choice = ColorStyle | "none";

/**
 * 색 스타일 비교: 지금 보고 있는 장면을 원본 + 스타일 5개로 실제 ffmpeg 필터(인코딩과 동일)로 렌더해 나란히 보여 준다.
 * 하나를 누르면 그 스타일을 프로젝트에 적용한다.
 */
export function ColorCompare({
  clipName, path, time, stats, strength, current, onPick, onClose, clipOverride, onClearOverride, selectionCount, isCompound, perClip,
}: {
  clipName: string;
  path: string;
  time: number;
  stats: ColorStats;
  strength: number;
  /** 프로젝트 설정 */
  current: Choice;
  /** 이 파일에 따로 지정된 스타일 (없으면 undefined) */
  clipOverride: Choice | undefined;
  onPick: (c: Choice, target: CompareTarget) => void;
  onClearOverride: () => void;
  /** 타임라인에서 선택한 조각들이 속한 클립(파일 또는 컴파운드) 수 (2개 이상이면 '선택한 조각' 대상을 보여 줌) */
  selectionCount: number;
  /** 지금 보는 곳이 컴파운드면 "이 컴파운드"에 적용 (구성원 모두 같은 값) */
  isCompound: boolean;
  /** 클립별 스타일을 고를 수 있는지 (클립마다 따로일 때). 아니면 프로젝트 설정에만 적용 */
  perClip: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation("editor");
  const [imgs, setImgs] = useState<Record<string, string>>({});
  /** 대상 이름이 들어간 문구는 파일/컴파운드 두 벌 (조사·어순이 언어마다 다르다) */
  const U = isCompound ? "compound" : "file";
  // 여러 클립의 조각을 선택하고 열었다면 그 선택 모두에 적용하는 것을 기본으로
  const [picked, setTarget] = useState<CompareTarget>(() =>
    selectionCount > 1 ? "selection" : localStorage.getItem("compareTarget") === "project" ? "project" : "clip",
  );
  // 하나로 합치기에서는 늘 프로젝트 설정에 적용 (고른 대상은 기억해 두고 클립마다 따로에서 다시 쓴다)
  const target: CompareTarget = perClip ? picked : "project";
  useEffect(() => { if (perClip && picked !== "selection") localStorage.setItem("compareTarget", picked); }, [picked, perClip]);
  const selected = target === "clip" ? clipOverride ?? current : current;
  const [err, setErr] = useState<string | null>(null);
  const options: { id: Choice; label: string; desc: string }[] = [{ id: "none", label: t("compare.original"), desc: t("compare.noCorrection") }, ...COLOR_STYLES];

  useEffect(() => {
    let alive = true;
    const nonce = Date.now();
    void (async () => {
      for (const o of options) {
        const filter = o.id === "none" ? "" : styleFilter(stats, strength, o.id) ?? "";
        try {
          const file = await invoke<string>("render_frame", { path, time, filter, name: `cmp-${o.id}-${nonce}` });
          if (alive) setImgs((m) => ({ ...m, [o.id]: `${convertFileSrc(file)}?v=${nonce}` }));
        } catch (e) {
          if (alive) setErr(String(e));
        }
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, time, strength]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  return (
    <div className="modal-back" onMouseDown={onClose}>
      <div className="modal" role="dialog" aria-label={t("compare.title")} onMouseDown={(e) => e.stopPropagation()}>
        <div className="panel-head">
          <b>{t("compare.title")}</b>
          <span className="small dim">{t("compare.subtitle", { name: clipName, time: formatTime(time), strength: Math.round(strength * 100) })}</span>
          <button onClick={onClose} aria-label={t("compare.close")}>×</button>
        </div>
        {!perClip ? (
          <div className="cmptarget">
            <span className="small dim">{t("compare.joinTarget")}</span>
            {clipOverride && clipOverride !== "none" && (
              <button onClick={onClearOverride} title={t(`compare.${U}.clearLegacyTip`)}>{t(`compare.${U}.clearLegacy`)}</button>
            )}
          </div>
        ) : (
        <div className="cmptarget">
          <span className="small dim">{t("compare.target")}</span>
          <button className={target === "clip" ? "on" : ""} onClick={() => setTarget("clip")}>{t(`compare.${U}.only`)}</button>
          {selectionCount > 1 && (
            <button className={target === "selection" ? "on" : ""} onClick={() => setTarget("selection")} title={t("compare.selectionTip")}>
              {t("compare.selection", { count: selectionCount })}
            </button>
          )}
          <button className={target === "project" ? "on" : ""} onClick={() => setTarget("project")}>{t("compare.project")}</button>
          {target === "clip" && clipOverride && (
            <button onClick={onClearOverride} title={t(`compare.${U}.clearTip`)}>{t(`compare.${U}.clear`)}</button>
          )}
          <span className="small dim">{clipOverride ? t(`compare.${U}.overridden`) : t(`compare.${U}.followsProject`)}</span>
        </div>
        )}
        {err && <div className="small err-text" style={{ padding: "0 10px" }}>{err}</div>}
        <div className="cmpgrid">
          {options.map((o) => {
            const p = o.id === "none" ? null : colorParams(stats, strength, o.id);
            const resolved = o.id === "auto" ? COLOR_STYLES.find((x) => x.id === resolveStyle("auto", stats))?.label : null;
            return (
              <button key={o.id} className={`cmpcard ${selected === o.id ? "on" : ""}`} onClick={() => onPick(o.id, target)} title={o.desc}>
                {imgs[o.id] ? <img src={imgs[o.id]} alt={o.label} /> : <div className="cmpwait">{t("compare.rendering")}</div>}
                <div className="cmpinfo">
                  <b>{o.label}</b>{resolved ? <span className="dim small"> → {t(`compare.${U}.resolved`, { style: resolved })}</span> : null}
                  <div className="small dim">{p ? describe(p) : t("compare.noCorrection")}{o.id !== "none" && resolveStyle(o.id, stats) === "clear" ? ` · ${t("compare.skyBoost")}` : ""}</div>
                  <div className="small dim">{o.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
        <div className="small dim" style={{ padding: "0 12px 12px" }}>
          {t(`compare.${U}.help`)}
        </div>
      </div>
    </div>
  );
}
