import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatDuration } from "../core/eta";
import type { OptionId, Plan, SpeedOption } from "../core/speedPlan";

/** 큐에 넣기 전 속도 선택 창: 이 Mac에서 잰 예상 시간으로 방식을 고른다 */
export function SpeedPlanDialog({ plan, where, onPick, onCancel }: { plan: Plan; where: string; onPick: (o: SpeedOption) => void; onCancel: () => void }) {
  const { t } = useTranslation("engine");
  const [sel, setSel] = useState<OptionId>(plan.best);
  const best = plan.options.find((o) => o.id === plan.best)!;
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onCancel]);
  const diff = (o: SpeedOption) => {
    const d = best.estSec - o.estSec;
    if (o.id === best.id) return t("speedDialog.default");
    return d >= 0 ? t("speedDialog.faster", { d: formatDuration(d) }) : t("speedDialog.slower", { d: formatDuration(-d) });
  };
  const pick = plan.options.find((o) => o.id === sel)!;
  return (
    <div className="modal-back" onMouseDown={onCancel}>
      <div className="modal speed" role="dialog" aria-label={t("speedDialog.aria")} onMouseDown={(e) => e.stopPropagation()}>
        <div className="panel-head">
          <b>{t("speedDialog.title")}</b>
          <span className="small dim">{where}</span>
          <button onClick={onCancel} aria-label={t("speedDialog.close")}>×</button>
        </div>
        <ul className="speedopts">
          {plan.options.map((o) => (
            <li key={o.id} className={sel === o.id ? "on" : ""} onClick={() => setSel(o.id)}>
              <input type="radio" name="speedopt" checked={sel === o.id} onChange={() => setSel(o.id)} />
              <div>
                <div>
                  <b>{o.label}</b>{" "}
                  <span className={`tag ${o.changesLook ? "warn" : "ok"}`}>{o.changesLook ? t("speedDialog.changesLook") : t("speedDialog.sameQuality")}</span>
                </div>
                <div className="small dim">{o.detail}</div>
              </div>
              <div className="speedest">
                <b className="mono">{t("speedDialog.about", { d: formatDuration(o.estSec) })}</b>
                <div className="small dim">{diff(o)} · {t("speedDialog.speedX", { n: o.speed.toFixed(1) })}</div>
              </div>
            </li>
          ))}
        </ul>
        <div className="checkfoot">
          <span className="small dim">{t("speedDialog.foot")}</span>
          <button onClick={onCancel}>{t("speedDialog.cancel")}</button>
          <button className="primary" onClick={() => onPick(pick)}>{t("speedDialog.add")}</button>
        </div>
      </div>
    </div>
  );
}
