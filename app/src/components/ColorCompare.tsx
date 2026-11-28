import { useEffect, useState } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { COLOR_STYLES, colorParams, describe, resolveStyle, styleFilter, type ColorStats, type ColorStyle } from "../core/color";

export type CompareTarget = "clip" | "selection" | "project";
import { formatTime } from "../core/editor";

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
  const [imgs, setImgs] = useState<Record<string, string>>({});
  const unit = isCompound ? "이 컴파운드" : "이 파일";
  // 여러 클립의 조각을 선택하고 열었다면 그 선택 모두에 적용하는 것을 기본으로
  const [picked, setTarget] = useState<CompareTarget>(() =>
    selectionCount > 1 ? "selection" : localStorage.getItem("compareTarget") === "project" ? "project" : "clip",
  );
  // 하나로 합치기에서는 늘 프로젝트 설정에 적용 (고른 대상은 기억해 두고 클립마다 따로에서 다시 쓴다)
  const target: CompareTarget = perClip ? picked : "project";
  useEffect(() => { if (perClip && picked !== "selection") localStorage.setItem("compareTarget", picked); }, [picked, perClip]);
  const selected = target === "clip" ? clipOverride ?? current : current;
  const [err, setErr] = useState<string | null>(null);
  const options: { id: Choice; label: string; desc: string }[] = [{ id: "none", label: "원본", desc: "보정 없음" }, ...COLOR_STYLES];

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
      <div className="modal" role="dialog" aria-label="색 스타일 비교" onMouseDown={(e) => e.stopPropagation()}>
        <div className="panel-head">
          <b>색 스타일 비교</b>
          <span className="small dim">{clipName} · 원본 {formatTime(time)} · 강도 {Math.round(strength * 100)}% · 실제 인코딩과 같은 필터로 렌더</span>
          <button onClick={onClose} aria-label="닫기">×</button>
        </div>
        {!perClip ? (
          <div className="cmptarget">
            <span className="small dim">적용 대상: 전체 (프로젝트 설정) — 영상 1편에는 색 스타일 하나를 씁니다. 클립별 스타일은 결과 방식이 '클립마다 따로'일 때 고를 수 있습니다</span>
            {clipOverride && clipOverride !== "none" && (
              <button onClick={onClearOverride} title={`예전에 ${unit}에 따로 정한 스타일을 지우고 프로젝트 설정을 따릅니다`}>{unit}의 예전 지정 해제</button>
            )}
          </div>
        ) : (
        <div className="cmptarget">
          <span className="small dim">적용 대상</span>
          <button className={target === "clip" ? "on" : ""} onClick={() => setTarget("clip")}>{unit}만</button>
          {selectionCount > 1 && (
            <button className={target === "selection" ? "on" : ""} onClick={() => setTarget("selection")} title="타임라인에서 선택한 조각들이 속한 파일·컴파운드 모두">
              선택한 조각 ({selectionCount}개 클립)
            </button>
          )}
          <button className={target === "project" ? "on" : ""} onClick={() => setTarget("project")}>전체 (프로젝트 설정)</button>
          {target === "clip" && clipOverride && (
            <button onClick={onClearOverride} title={`${unit}의 개별 지정을 지우고 프로젝트 설정을 따릅니다`}>{unit} 지정 해제</button>
          )}
          <span className="small dim">{clipOverride ? `${unit}는 개별 지정됨` : `${unit}는 프로젝트 설정을 따름`}</span>
        </div>
        )}
        {err && <div className="small err-text" style={{ padding: "0 10px" }}>{err}</div>}
        <div className="cmpgrid">
          {options.map((o) => {
            const p = o.id === "none" ? null : colorParams(stats, strength, o.id);
            const resolved = o.id === "auto" ? COLOR_STYLES.find((x) => x.id === resolveStyle("auto", stats))?.label : null;
            return (
              <button key={o.id} className={`cmpcard ${selected === o.id ? "on" : ""}`} onClick={() => onPick(o.id, target)} title={o.desc}>
                {imgs[o.id] ? <img src={imgs[o.id]} alt={o.label} /> : <div className="cmpwait">만드는 중…</div>}
                <div className="cmpinfo">
                  <b>{o.label}</b>{resolved ? <span className="dim small"> → {unit}는 {resolved}</span> : null}
                  <div className="small dim">{p ? describe(p) : "보정 없음"}{o.id !== "none" && resolveStyle(o.id, stats) === "clear" ? " · 하늘 강조" : ""}</div>
                  <div className="small dim">{o.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
        <div className="small dim" style={{ padding: "0 12px 12px" }}>
          "{unit}만"은 {unit}에만, "선택한 조각"은 타임라인에서 고른 조각이 속한 파일·컴파운드 모두에, "전체"는 개별 지정이 없는 클립 모두에 적용합니다. 값은 파일마다 따로 계산하고, 컴파운드는 구성 파일을 함께 분석한 값 하나를 씁니다. "추천"은 어두운 클립에 야간, 파란 하늘이 뚜렷한 클립에 맑은 날, 나머지에 표준을 씁니다.
        </div>
      </div>
    </div>
  );
}
